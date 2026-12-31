// 수업용 타이머(timer.html). 로그인한 교사만 씁니다.
(async function () {
  const $ = (id) => document.getElementById(id);

  function showMessage(text) {
    $("page-message").textContent = text;
    $("page-message").hidden = !text;
  }

  if (typeof CONFIG === "undefined") {
    showMessage("설정 파일(js/config.js)을 읽지 못했습니다. 따옴표나 쉼표가 빠지지 않았는지 확인해 주세요.");
    return;
  }

  // 바탕색을 칠하고, 밝은 색이면 제목 글자를 어둡게 바꿉니다.
  const root = document.documentElement;
  root.style.setProperty("--board", CONFIG.backgroundColor);
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
  if (r * 0.299 + g * 0.587 + b * 0.114 > 150) root.style.setProperty("--on-board", "#1d2621");

  // 로그인 확인. 로그인하지 않았으면 첫 화면으로 보냅니다.
  const goHome = () => location.replace("index.html");
  try {
    const client = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
    const { data: { session }, error } = await client.auth.getSession();
    if (!session) {
      if (error && error.name === "AuthRetryableFetchError") {
        showMessage("로그인 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.");
      } else {
        goHome();
      }
      return;
    }
    client.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") goHome(); });
  } catch (error) {
    console.error(error);
    showMessage("타이머를 준비하지 못했습니다. lib/supabase.js 파일과 js/config.js의 Supabase 주소, 공개 키를 확인해 주세요.");
    return;
  }

  // ---- 시간 ----
  // 1초씩 빼지 않고 끝나는 시각(endAt)에서 지금 시각을 뺍니다.
  // 그래서 다른 창을 보는 동안 화면이 쉬어도 시간이 틀리지 않습니다.
  let total = 5 * 60 * 1000; // 맞춰 둔 시간(1000 = 1초)
  let left = total; // 가고 있지 않을 때 남은 시간
  let endAt = 0; // 끝나는 시각
  let state = "ready"; // ready(준비), running(가는 중), paused(멈춤), done(끝)
  let ticker;

  const STATE_TEXT = { ready: "", running: "", paused: "멈춤", done: "시간이 끝났습니다" };

  function drawTime() {
    const seconds = Math.ceil(left / 1000);
    const text = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
    if ($("time").textContent === text) return;
    $("time").textContent = text;
    document.title = text + " 수업용 타이머";
  }

  function change(next) {
    state = next;
    clearInterval(ticker);
    if (state === "running") ticker = setInterval(tick, 100);
    document.body.classList.toggle("done", state === "done");
    $("state").textContent = STATE_TEXT[state];
    $("start").textContent = state === "paused" ? "이어서 시작" : "시작";
    const focused = document.activeElement;
    $("start").disabled = state === "running";
    $("pause").disabled = state !== "running";
    $("settings").disabled = state === "running";
    // 누른 단추가 잠기면 키보드 초점을 다음에 누를 단추로 옮깁니다.
    if (focused === $("start") && $("start").disabled) $("pause").focus();
    if (focused === $("pause") && $("pause").disabled) $("start").focus();
    drawTime();
  }

  function tick() {
    if (state !== "running") return;
    left = Math.max(0, endAt - Date.now());
    if (left > 0) {
      keepBellOnTime();
      drawTime();
      return;
    }
    if (bellIsLate()) ringAfter(0);
    change("done");
  }

  function setTotal(ms) {
    stopBell();
    total = left = ms;
    $("custom-message").textContent = "";
    change("ready");
  }

  $("start").addEventListener("click", function () {
    if (state === "done") left = total; // 끝난 뒤에 누르면 같은 시간으로 다시 갑니다.
    endAt = Date.now() + left;
    ringAfter(left);
    change("running");
  });

  $("pause").addEventListener("click", function () {
    tick(); // 누른 순간의 남은 시간으로 맞춥니다.
    if (state !== "running") return;
    stopBell();
    change("paused");
  });

  $("reset").addEventListener("click", () => setTotal(total));

  document.querySelectorAll("[data-minutes]").forEach((button) => {
    button.addEventListener("click", () => setTotal(button.dataset.minutes * 60 * 1000));
  });

  $("custom").addEventListener("submit", function (event) {
    event.preventDefault();
    const seconds = Number($("minutes").value) * 60 + Number($("seconds").value);
    if (!seconds) {
      $("custom-message").textContent = "시간을 1초 이상으로 적어 주세요.";
      return;
    }
    setTotal(seconds * 1000);
  });

  // 다른 창에서 돌아오면 바로 맞춥니다.
  document.addEventListener("visibilitychange", tick);

  // ---- 소리 ----
  // 가려진 창에서는 브라우저가 화면 일을 늦추므로, 시작할 때 소리를 미리 예약해 둡니다.
  let audio;
  let bell = null; // { notes, at } at은 소리 시계(audio.currentTime)로 울릴 시각

  function ringAfter(ms) {
    stopBell();
    try {
      audio = audio || new AudioContext();
      audio.resume().catch(console.error);
      const at = audio.currentTime + ms / 1000;
      bell = { at, notes: [0, 0.35, 0.7].map((gap) => makeNote(at + gap)) };
    } catch (error) {
      console.error(error); // 소리를 못 내도 타이머는 그대로 갑니다.
    }
  }

  function makeNote(at) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = 880;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.5, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    note.connect(volume).connect(audio.destination);
    note.start(at);
    note.stop(at + 0.3);
    return note;
  }

  function stopBell() {
    if (bell) bell.notes.forEach((note) => note.stop());
    bell = null;
  }

  // 컴퓨터가 잠들면 소리 시계도 멈춥니다. 예약이 어긋났으면 다시 잡습니다.
  function keepBellOnTime() {
    if (bell && Math.abs(bell.at - audio.currentTime - left / 1000) > 0.3) ringAfter(left);
  }
  function bellIsLate() {
    return bell && bell.at - audio.currentTime > 0.3;
  }

  setTotal(total);
  $("timer-view").hidden = false;
})();
