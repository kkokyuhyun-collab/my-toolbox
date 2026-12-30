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
    watch(client, data.code);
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
