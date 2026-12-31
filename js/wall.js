// 교사 화면: 담벼락을 만들고, 목록을 보고, 하나를 엽니다. (wall.html?c=담벼락코드)
(async function () {
  const { $, start, showMessage, watch } = Wall;
  const client = start();
  if (!client) return;

  const goHome = () => location.replace("index.html");
  const { data: { session }, error: loginError } = await client.auth.getSession();
  if (!session) {
    if (loginError && loginError.name === "AuthRetryableFetchError") {
      showMessage("로그인 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.");
    } else {
      goHome();
    }
    return;
  }
  client.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") goHome(); });

  const code = new URLSearchParams(location.search).get("c");
  if (code) openWall(code);
  else showList();

  async function showList() {
    $("list-view").hidden = false;
    // 데이터베이스가 내 담벼락만 돌려줍니다.
    const { data, error } = await client.from("walls")
      .select("code, title, question, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      showMessage("담벼락 목록을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.");
      return;
    }
    $("no-walls").hidden = data.length > 0;
    $("walls").replaceChildren(...data.map(makeWallLink));
  }

  function makeWallLink(wall) {
    const link = document.createElement("a");
    link.className = "wall-link";
    link.href = "wall.html?c=" + encodeURIComponent(wall.code);
    const title = document.createElement("strong");
    title.textContent = wall.title;
    const date = document.createElement("span");
    date.className = "desc";
    date.textContent = new Date(wall.created_at).toLocaleDateString("ko-KR") + "에 만듦";
    link.append(title);
    if (wall.question) {
      const question = document.createElement("span");
      question.textContent = wall.question;
      link.append(question);
    }
    link.append(date);
    const item = document.createElement("li");
    item.append(link);
    return item;
  }

  $("new-wall").addEventListener("submit", async function (event) {
    event.preventDefault();
    const title = $("title").value.trim();
    $("new-message").textContent = title ? "" : "제목을 적어 주세요.";
    if (!title) return;
    $("new-button").disabled = true;
    const { data, error } = await client.from("walls")
      .insert({ title, question: $("question").value.trim() })
      .select("code").single();
    $("new-button").disabled = false;
    if (error) {
      console.error(error);
      $("new-message").textContent = "담벼락을 만들지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.";
      return;
    }
    this.reset();
    location.href = "wall.html?c=" + encodeURIComponent(data.code);
  });

  async function openWall(code) {
    $("to-list").hidden = false;
    // 내 담벼락인지 먼저 확인합니다. 남의 담벼락은 데이터베이스가 돌려주지 않습니다.
    const { data, error } = await client.from("walls").select("code").eq("code", code).maybeSingle();
    if (error) {
      console.error(error);
      showMessage("담벼락을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.");
      return;
    }
    if (!data) {
      showMessage("내 담벼락 가운데 이 주소의 담벼락이 없습니다. 담벼락 목록에서 다시 골라 주세요.");
      return;
    }
    drawEntry(data.code);
    manageWall(data.code);
  }

  // 글과 설정을 관리합니다. 숨긴 글도 봐야 하므로 read_wall 대신 표를 직접 읽습니다.
  function manageWall(code) {
    const photos = client.storage.from("wall");
    let wall;
    const checkNow = watch(client, code, { read, onCard: addTools, onChange: drawSettings });

    async function read(seen, signal) {
      const { data, error } = await client.from("walls")
        .select("id, version, title, question, is_open, approve")
        .eq("code", code).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!data || data.version === seen) return data;
      const { data: posts, error: postsError } = await client.from("posts")
        .select("id, nickname, body, photo, hidden")
        .eq("wall_id", data.id).order("created_at").abortSignal(signal);
      if (postsError) throw postsError;
      return { ...data, posts };
    }

    // 단추를 잠그고 일을 한 뒤 화면을 새로 확인합니다. 실패하면 안내를 보여 줍니다.
    async function run(buttons, message, failText, work) {
      buttons.forEach((button) => { button.disabled = true; });
      message.textContent = "";
      try {
        await work();
      } catch (error) {
        console.error(error);
        message.textContent = failText;
      }
      buttons.forEach((button) => { button.disabled = false; });
      checkNow();
    }

    // 이름이 prefix로 시작하는 사진을 모두 지웁니다. 비워 두면 담벼락 폴더 전체입니다.
    // 권한이 없으면 저장소가 오류 없이 넘어가므로, 정말 없어졌는지 목록으로 확인합니다.
    async function removePhotos(prefix) {
      for (;;) {
        const { data: files, error } = await photos.list(code, { limit: 100, search: prefix });
        if (error) throw error;
        if (!files.length) return;
        const { data: removed, error: removeError } = await photos.remove(files.map((file) => code + "/" + file.name));
        if (removeError) throw removeError;
        if (!removed.length) throw new Error("사진 파일이 지워지지 않았습니다.");
      }
    }

    // 글 카드 ---------------------------------------------------

    function makeButton(text, className) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.className = className;
      return button;
    }

    function addTools(card, post) {
      if (!card.querySelector(".post-tools")) {
        const tools = document.createElement("div");
        tools.className = "post-tools";
        const hideButton = makeButton("", "hide-button");
        const deleteButton = makeButton("지우기", "danger");
        const message = document.createElement("p");
        message.className = "login-message";
        message.setAttribute("role", "alert");
        tools.append(hideButton, deleteButton, message);
        card.append(tools);
        const buttons = [hideButton, deleteButton];

        hideButton.addEventListener("click", () => {
          const hidden = !card.classList.contains("post-hidden");
          run(buttons, message, "바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.", async () => {
            const { error } = await client.from("posts").update({ hidden }).eq("id", post.id);
            if (error) throw error;
          });
        });

        deleteButton.addEventListener("click", () => {
          if (!confirm(post.nickname + "의 글을 지울까요?" + (post.photo ? " 사진도 함께 지워집니다." : "") + "\n지운 글은 되살릴 수 없습니다.")) return;
          run(buttons, message, "다 지우지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.", async () => {
            // 사진부터 지웁니다. 글이 먼저 없어지면 남은 사진을 찾을 수 없습니다.
            if (post.photo) await removePhotos(post.photo);
            const { error } = await client.from("posts").delete().eq("id", post.id);
            if (error) throw error;
          });
        });
      }
      card.classList.toggle("post-hidden", post.hidden);
      card.querySelector(".hide-button").textContent = post.hidden ? "보이기" : "숨기기";
    }

    // 담벼락 설정 -------------------------------------------------

    function drawSettings(next) {
      wall = next;
      $("open-state").textContent = wall.is_open ? "지금 글을 받고 있습니다." : "글 받기를 멈췄습니다.";
      $("open-button").textContent = wall.is_open ? "글 받기 멈추기" : "글 받기 다시 열기";
      $("approve-state").textContent = wall.approve
        ? "새 글은 숨긴 채로 들어옵니다. 글마다 ‘보이기’를 눌러야 학생에게 보입니다."
        : "새 글이 학생에게 바로 보입니다. 숨긴 글은 그대로 숨겨 둡니다.";
      $("approve-button").textContent = wall.approve ? "새 글 바로 보여 주기" : "내가 확인한 글만 보여 주기";
    }

    async function change(values) {
      const { error } = await client.from("walls").update(values).eq("code", code);
      if (error) throw error;
      drawSettings({ ...wall, ...values });
    }

    const settingButtons = [$("open-button"), $("approve-button"), $("delete-wall")];
    const changeFail = "바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.";
    $("open-button").addEventListener("click", () =>
      run(settingButtons, $("manage-message"), changeFail, () => change({ is_open: !wall.is_open })));
    $("approve-button").addEventListener("click", () =>
      run(settingButtons, $("manage-message"), changeFail, () => change({ approve: !wall.approve })));

    $("delete-wall").addEventListener("click", () => {
      if (!confirm("‘" + wall.title + "’ 담벼락을 통째로 지울까요?\n글과 사진이 모두 지워지고 되살릴 수 없습니다.")) return;
      run(settingButtons, $("manage-message"), "다 지우지 못했습니다. 글 받기는 멈췄을 수 있습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.", async () => {
        $("delete-wall").textContent = "지우는 중…";
        try {
          // 담벼락이 없어지면 사진을 지울 권한도 없어집니다.
          // 그래서 새 사진을 막고, 폴더를 비운 다음, 담벼락을 맨 나중에 지웁니다.
          await change({ is_open: false });
          await removePhotos("");
          await new Promise((resolve) => setTimeout(resolve, 3000)); // 막기 직전에 올리던 사진을 기다립니다.
          await removePhotos("");
          const { error } = await client.from("walls").delete().eq("code", code);
          if (error) throw error;
          location.replace("wall.html");
        } finally {
          $("delete-wall").textContent = "담벼락 지우기";
        }
      });
    });
  }

  function drawEntry(code) {
    const url = new URL("w.html?c=" + code, location.href);
    $("student-link").href = url.href;
    $("student-link").textContent = url.href;
    $("local-warning").hidden = !(url.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
    const qr = qrcode(0, "M"); // 0: 주소 길이에 맞는 크기를 스스로 고릅니다.
    qr.addData(url.href);
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  }
})();
