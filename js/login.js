// 로그인과 로그아웃을 맡습니다. 로그인한 뒤에만 도구를 보여 줍니다.
(function () {
  if (typeof CONFIG === "undefined") return; // 안내는 js/main.js가 보여 줍니다.

  const $ = (id) => document.getElementById(id);
  const form = $("login");
  const loginButton = $("login-button");
  const loginMessage = $("login-message");
  const logoutButton = $("logout");
  const pageMessage = $("page-message");
  let signedIn = null; // 아직 확인하지 않음

  function showPageMessage(text) {
    pageMessage.textContent = text;
    pageMessage.hidden = !text;
  }

  function render(session) {
    // 로그인 유지 신호는 여러 번 오므로 상태가 바뀔 때만 다시 그립니다.
    if (signedIn === Boolean(session)) return;
    signedIn = Boolean(session);
    showPageMessage("");
    loginMessage.textContent = "";
    form.reset();
    form.hidden = signedIn;
    $("member-bar").hidden = !signedIn;
    if (signedIn) showTools();
    else hideTools();
  }

  function explain(error) {
    if (error.name === "AuthRetryableFetchError") {
      return "로그인 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.";
    }
    if (error.status === 429) {
      return "로그인을 너무 여러 번 시도했습니다. 잠시 기다렸다가 다시 시도해 주세요.";
    }
    switch (error.code) {
      case "invalid_credentials":
        return "이메일 또는 비밀번호가 맞지 않습니다. 다시 확인해 주세요.";
      case "email_not_confirmed":
        return "아직 이메일 확인이 끝나지 않은 계정입니다. Supabase에서 계정 상태를 확인해 주세요.";
      case "user_banned":
        return "사용이 막힌 계정입니다. Supabase에서 계정 상태를 확인해 주세요.";
      case "validation_failed":
        return "이메일 주소의 형식이 맞지 않습니다. 다시 확인해 주세요.";
      default:
        return "로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요. (오류: " + (error.code || error.status || error.name) + ")";
    }
  }

  let client;
  try {
    client = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
  } catch (error) {
    console.error(error);
    showPageMessage("로그인을 준비하지 못했습니다. lib/supabase.js 파일과 js/config.js의 Supabase 주소, 공개 키를 확인해 주세요.");
    return;
  }

  // 처음 열 때, 로그인할 때, 로그아웃할 때 모두 이곳으로 알려 옵니다.
  client.auth.onAuthStateChange((event, session) => render(session));

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    loginMessage.textContent = "";
    loginButton.disabled = true;
    loginButton.textContent = "확인하는 중…";
    try {
      const { error } = await client.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value,
      });
      if (error) {
        loginMessage.textContent = explain(error);
        $("password").select();
      }
    } catch (error) {
      console.error(error);
      loginMessage.textContent = explain(error);
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "로그인";
    }
  });

  logoutButton.addEventListener("click", async function () {
    logoutButton.disabled = true;
    showPageMessage("");
    try {
      // 지금 쓰는 이 브라우저에서만 로그아웃합니다.
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch (error) {
      console.error(error);
      if (signedIn) showPageMessage("로그아웃하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
    } finally {
      logoutButton.disabled = false;
    }
  });
})();
