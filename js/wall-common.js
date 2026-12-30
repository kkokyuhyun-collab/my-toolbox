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
  function makePost(post) {
    const item = document.createElement("li");
    item.className = "post";
    const name = document.createElement("strong");
    name.textContent = post.nickname;
    const body = document.createElement("p");
    body.textContent = post.body;
    item.append(name, body);
    return item;
  }

  let cards = new Map(); // 이미 그린 카드는 다시 만들지 않습니다.
  function draw(wall) {
    document.title = wall.title;
    $("wall-title").textContent = wall.title;
    $("wall-question").textContent = wall.question;
    $("wall-question").hidden = !wall.question;
    cards = new Map(wall.posts.map((post) => [post.id, cards.get(post.id) || makePost(post)]));
    $("posts").replaceChildren(...[...cards.values()].reverse()); // 새 글이 맨 앞
    $("wall-view").hidden = false;
  }

  function showStatus(connected) {
    const text = !connected ? "연결이 끊겼습니다. 다시 확인하는 중입니다."
      : cards.size ? "글 " + cards.size + "개" : "아직 올라온 글이 없습니다.";
    if ($("wall-status").textContent !== text) $("wall-status").textContent = text;
  }

  // 4초마다 담벼락을 확인합니다. 돌려주는 함수를 부르면 바로 한 번 더 확인합니다.
  function watch(client, code, onChange) {
    let seen = 0; // 마지막으로 받은 version. 같으면 서버가 글을 보내지 않습니다.
    let busy = false;
    let again = false;
    let gone = false;
    let timer;

    async function check() {
      if (gone) return;
      if (busy) { again = true; return; }
      busy = true;
      clearTimeout(timer);
      const stopper = new AbortController();
      const limit = setTimeout(() => stopper.abort(), GIVE_UP_AFTER);
      try {
        const { data, error } = await client
          .rpc("read_wall", { p_code: code, p_seen: seen })
          .abortSignal(stopper.signal);
        if (error) throw error;
        if (!data) {
          gone = true;
          $("wall-view").hidden = true;
          showMessage("담벼락을 찾을 수 없습니다. 주소가 맞는지 확인해 주세요.");
          return;
        }
        if (data.version !== seen) {
          draw(data);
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
