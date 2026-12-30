// 학생 화면: 로그인 없이 글을 읽고 올립니다. 표는 읽지 않고 read_wall과 add_post 함수만 부릅니다.
(function () {
  const { $, start, showMessage, watch } = Wall;
  // 같은 브라우저에 교사 로그인이 남아 있어도 쓰지 않습니다.
  const client = start({ auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  if (!client) return;

  const code = (new URLSearchParams(location.search).get("c") || "").trim().toLowerCase();
  if (!code) {
    showMessage("담벼락 주소가 올바르지 않습니다. 선생님이 보여 준 QR이나 주소로 다시 들어와 주세요.");
    return;
  }

  const checkNow = watch(client, code, function (wall) {
    $("new-post").hidden = !wall.is_open;
    $("closed").hidden = wall.is_open;
  });

  function explain(error) {
    switch (error.message) {
      case "WALL_NOT_FOUND": return "담벼락을 찾을 수 없습니다. 선생님께 알려 주세요.";
      case "WALL_CLOSED": return "지금은 글을 받지 않는 담벼락입니다.";
      case "WALL_FULL": return "담벼락이 가득 차서 더 올릴 수 없습니다. 선생님께 알려 주세요.";
      case "TOO_FAST": return "글이 한꺼번에 많이 올라오고 있습니다. 잠시 뒤 다시 눌러 주세요.";
      default: return "글이 올라갔는지 확인하지 못했습니다. 내 글이 보이지 않으면 다시 눌러 주세요.";
    }
  }

  $("new-post").addEventListener("submit", async function (event) {
    event.preventDefault();
    const nickname = $("nickname").value.trim();
    const body = $("body").value.trim();
    $("post-done").textContent = "";
    $("post-error").textContent = nickname && body ? "" : "별명과 글을 모두 적어 주세요.";
    if (!nickname || !body) return;

    $("post-button").disabled = true;
    $("body").readOnly = true; // 올리는 동안 고친 글이 지워지지 않게 합니다.
    const { data, error } = await client.rpc("add_post", { p_code: code, p_nickname: nickname, p_body: body });
    $("post-button").disabled = false;
    $("body").readOnly = false;
    if (error) {
      console.error(error);
      $("post-error").textContent = explain(error);
    } else {
      $("body").value = "";
      $("post-done").textContent = data === "waiting" ? "올렸습니다. 선생님이 확인한 뒤에 보입니다." : "올렸습니다.";
    }
    checkNow();
  });
})();
