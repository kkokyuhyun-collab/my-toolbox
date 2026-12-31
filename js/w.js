// 학생 화면: 로그인 없이 글을 읽고 올립니다. 표는 읽지 않고 read_wall과 add_post 함수만 부릅니다.
// 사진은 담벼락 폴더에 두 장(이름.jpg, 이름_s.jpg)을 올린 다음, 그 이름을 글에 붙입니다.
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

  const checkNow = watch(client, code, {
    onChange(wall) {
      $("new-post").hidden = !wall.is_open;
      $("closed").hidden = wall.is_open;
    },
  });

  // 고른 사진. 다시 눌러도 같은 이름을 쓰므로 같은 사진 글이 두 번 올라가지 않습니다.
  let photo = null; // { name, large, small }

  function setPhoto(next) {
    if (photo) URL.revokeObjectURL($("photo-preview").src);
    photo = next;
    $("photo-ready").hidden = !photo;
    if (photo) $("photo-preview").src = URL.createObjectURL(photo.small);
    else {
      $("photo-preview").removeAttribute("src");
      $("photo").value = "";
    }
  }

  function lock(locked) { // 줄이거나 올리는 동안에는 내용을 바꾸지 못하게 합니다.
    for (const id of ["post-button", "photo", "photo-remove"]) $(id).disabled = locked;
    $("body").readOnly = locked;
  }

  $("photo").addEventListener("change", async function () {
    const file = this.files[0];
    $("post-done").textContent = "";
    $("post-error").textContent = "";
    if (!file) { setPhoto(null); return; }
    lock(true);
    $("post-done").textContent = "사진을 줄이는 중입니다…";
    try {
      setPhoto(await Photo.shrink(file));
    } catch (error) {
      console.error(error);
      setPhoto(null);
      $("post-error").textContent = "이 사진은 열 수 없습니다. 다른 사진을 골라 주세요.";
    }
    $("post-done").textContent = "";
    lock(false);
  });

  $("photo-remove").addEventListener("click", function () {
    setPhoto(null);
    $("photo").focus();
  });

  async function uploadPhoto() {
    const send = async (fileName, blob) => {
      const { error } = await client.storage.from("wall")
        .upload(code + "/" + fileName, blob, { contentType: "image/jpeg", cacheControl: "300" });
      // 409는 앞서 눌렀을 때 이미 올라간 파일입니다.
      if (error && String(error.statusCode) !== "409" && error.status !== 409) throw error;
    };
    await Promise.all([send(photo.name + ".jpg", photo.large), send(photo.name + "_s.jpg", photo.small)]);
  }

  function explainUpload(error) {
    return String(error.statusCode) === "403" || error.status === 403
      ? "이 담벼락에는 지금 사진을 올릴 수 없습니다. 선생님께 알려 주세요."
      : "사진을 올리지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.";
  }

  function explain(error) {
    switch (error.message) {
      case "WALL_NOT_FOUND": return "담벼락을 찾을 수 없습니다. 선생님께 알려 주세요.";
      case "WALL_CLOSED": return "지금은 글을 받지 않는 담벼락입니다.";
      case "WALL_FULL": return "담벼락이 가득 차서 더 올릴 수 없습니다. 선생님께 알려 주세요.";
      case "TOO_FAST": return "글이 한꺼번에 많이 올라오고 있습니다. 잠시 뒤 다시 눌러 주세요.";
      case "PHOTO_MISSING": return "사진이 다 올라가지 않았습니다. 다시 눌러 주세요.";
      default: return "글이 올라갔는지 확인하지 못했습니다. 내 글이 보이지 않으면 다시 눌러 주세요.";
    }
  }

  $("new-post").addEventListener("submit", async function (event) {
    event.preventDefault();
    const nickname = $("nickname").value.trim();
    const body = $("body").value.trim();
    $("post-done").textContent = "";
    $("post-error").textContent = !nickname ? "별명을 적어 주세요."
      : body || photo ? "" : "글을 적거나 사진을 골라 주세요.";
    if (!nickname || !(body || photo)) return;

    lock(true);
    if (photo) {
      $("post-done").textContent = "사진을 올리는 중입니다…";
      try {
        await uploadPhoto();
      } catch (error) {
        console.error(error);
        $("post-done").textContent = "";
        $("post-error").textContent = explainUpload(error);
        lock(false);
        checkNow();
        return;
      }
    }
    const { data, error } = await client.rpc("add_post", {
      p_code: code, p_nickname: nickname, p_body: body, p_photo: photo ? photo.name : null,
    });
    lock(false);
    $("post-done").textContent = "";
    if (error && error.code === "23505" && photo) {
      // 사진 이름이 이미 쓰였다면, 답을 못 받았던 앞의 글이 사실은 올라간 것입니다.
      $("body").value = "";
      setPhoto(null);
      $("post-done").textContent = "앞서 누른 글이 이미 올라가 있습니다.";
    } else if (error) {
      console.error(error);
      $("post-error").textContent = explain(error);
    } else {
      $("body").value = "";
      setPhoto(null);
      $("post-done").textContent = data === "waiting" ? "올렸습니다. 선생님이 확인한 뒤에 보입니다." : "올렸습니다.";
    }
    checkNow();
  });
})();
