// 교사 화면(wall.html)과 학생 화면(w.html)이 함께 쓰는 기능입니다.
const Wall = (function () {
  const CHECK_EVERY = 4000; // 새 글을 확인하는 간격(1000 = 1초)
  const GIVE_UP_AFTER = 10000; // 답이 없으면 끊고 다시 확인하는 시간
  const $ = (id) => document.getElementById(id);

  function showMessage(text) {
    $("page-message").textContent = text;
    $("page-message").hidden = !text;
  }

  // 바탕색을 칠하고 Supabase에 연결합니다. 실패하면 안내를 보여 주고 null을 돌려줍니다.
  function start(options) {
    if (typeof CONFIG === "undefined") {
      showMessage("설정 파일(js/config.js)을 읽지 못했습니다. 따옴표나 쉼표가 빠지지 않았는지 확인해 주세요.");
      return null;
    }
    const root = document.documentElement;
    root.style.setProperty("--board", CONFIG.backgroundColor);
    const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
    if (r * 0.299 + g * 0.587 + b * 0.114 > 150) root.style.setProperty("--on-board", "#1d2621");
    try {
      return supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, options);
    } catch (error) {
      console.error(error);
      showMessage("담벼락을 준비하지 못했습니다. lib/supabase.js 파일과 js/config.js의 Supabase 주소, 공개 키를 확인해 주세요.");
      return null;
    }
  }

  // 학생이 쓴 글은 반드시 textContent로만 넣습니다. innerHTML을 쓰면 글이 코드로 실행될 수 있습니다.
  function makePost(post, photoUrl) {
    const item = document.createElement("li");
    item.className = "post";
    const name = document.createElement("strong");
    name.textContent = post.nickname;
    item.append(name);
    if (post.photo) item.append(makePhoto(post, photoUrl));
    if (post.body) {
      const body = document.createElement("p");
      body.textContent = post.body;
      item.append(body);
    }
    return item;
  }

  // 목록에는 작은 사진(_s.jpg)만 받고, 누를 때 큰 사진을 받습니다.
  function makePhoto(post, photoUrl) {
    const image = document.createElement("img");
    image.src = photoUrl(post.photo + "_s.jpg");
    image.alt = post.nickname + "의 사진";
    image.loading = "lazy";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "photo";
    button.title = "크게 보기";
    button.append(image);
    button.addEventListener("click", () => openViewer(post, photoUrl(post.photo + ".jpg")));
    return button;
  }

  // 큰 사진을 보여 주는 창. 사진이나 창 바깥, 닫기 단추, Esc 키로 닫습니다.
  const viewer = document.createElement("dialog");
  viewer.className = "viewer";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "닫기";
  viewer.append(closeButton);
  viewer.addEventListener("click", () => viewer.close());
  document.body.append(viewer);

  function openViewer(post, url) {
    const image = document.createElement("img"); // 앞서 본 사진이 잠깐 비치지 않게 새로 만듭니다.
    image.src = url;
    image.alt = post.nickname + "의 사진";
    viewer.dataset.post = post.id;
    viewer.replaceChildren(image, closeButton);
    viewer.showModal();
  }

  let cards = new Map(); // 이미 그린 카드는 다시 만들지 않습니다.
  let hiddenCount = 0; // 교사 화면에서만 숨긴 글이 함께 옵니다.
  function draw(wall, photoUrl, onCard) {
    document.title = wall.title;
    $("wall-title").textContent = wall.title;
    $("wall-question").textContent = wall.question;
    $("wall-question").hidden = !wall.question;
    cards = new Map(wall.posts.map((post) => [post.id, cards.get(post.id) || makePost(post, photoUrl)]));
    hiddenCount = wall.posts.filter((post) => post.hidden).length;
    if (onCard) wall.posts.forEach((post) => onCard(cards.get(post.id), post));
    const focused = document.activeElement;
    $("posts").replaceChildren(...[...cards.values()].reverse()); // 새 글이 맨 앞
    // 카드를 다시 놓으면 키보드 초점이 풀리므로 되돌립니다.
    if (focused !== document.activeElement && focused.isConnected) focused.focus({ preventScroll: true });
    if (viewer.open && !cards.has(viewer.dataset.post)) viewer.close(); // 숨기거나 지운 글의 사진은 닫습니다.
    $("wall-view").hidden = false;
  }

  function showStatus(connected) {
    const text = !connected ? "연결이 끊겼습니다. 다시 확인하는 중입니다."
      : cards.size ? "글 " + cards.size + "개" + (hiddenCount ? " (숨긴 글 " + hiddenCount + "개)" : "") : "아직 올라온 글이 없습니다.";
    if ($("wall-status").textContent !== text) $("wall-status").textContent = text;
  }

  // 4초마다 담벼락을 확인합니다. 돌려주는 함수를 부르면 바로 한 번 더 확인합니다.
  // onChange(wall): 바뀐 담벼락을 그린 뒤에 부릅니다.
  // read(seen, signal): 담벼락을 읽는 방법. 안 주면 학생용 read_wall 함수로 읽습니다.
  // onCard(card, post): 글 카드마다 덧붙일 것이 있을 때 부릅니다.
  function watch(client, code, { onChange, read, onCard } = {}) {
    const photoUrl = (name) => client.storage.from("wall").getPublicUrl(code + "/" + name).data.publicUrl;
    let seen = 0; // 마지막으로 받은 version. 같으면 서버가 글을 보내지 않습니다.
    let busy = false;
    let again = false;
    let gone = false;
    let timer;

    async function readAsStudent(seen, signal) {
      const { data, error } = await client.rpc("read_wall", { p_code: code, p_seen: seen }).abortSignal(signal);
      if (error) throw error;
      return data;
    }

    async function check() {
      if (gone) return;
      if (busy) { again = true; return; }
      busy = true;
      clearTimeout(timer);
      const stopper = new AbortController();
      const limit = setTimeout(() => stopper.abort(), GIVE_UP_AFTER);
      try {
        const data = await (read || readAsStudent)(seen, stopper.signal);
        if (!data) {
          gone = true;
          $("wall-view").hidden = true;
          showMessage("담벼락을 찾을 수 없습니다. 주소가 맞는지 확인해 주세요.");
          return;
        }
        if (data.version !== seen) {
          draw(data, photoUrl, onCard);
          if (onChange) onChange(data);
          seen = data.version;
        }
        showMessage("");
        showStatus(true);
      } catch (error) {
        console.error(error);
        if (seen) showStatus(false);
        else showMessage("담벼락을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요. 잠시 뒤 다시 시도합니다.");
      } finally {
        clearTimeout(limit);
        busy = false;
        if (again) { again = false; check(); }
        else timer = setTimeout(tick, CHECK_EVERY);
      }
    }

    // 다른 탭을 보는 동안에는 쉬고, 돌아오면 바로 확인합니다.
    function tick() { if (!document.hidden) check(); }
    document.addEventListener("visibilitychange", tick);

    check();
    return check;
  }

  return { $, start, showMessage, watch };
})();
