// js/config.js의 내용을 읽어 첫 화면을 그립니다. 평소에는 고칠 필요가 없습니다.
// 도구는 로그인한 뒤에 js/login.js가 showTools()를 불러야 그려집니다.
(function () {
  const HOLE_GAP = 32; // css/style.css의 --hole-gap과 같은 값
  const groupsBox = document.getElementById("groups");

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  if (typeof CONFIG === "undefined") {
    groupsBox.hidden = false;
    groupsBox.append(make("p", "notice",
      "설정 파일(js/config.js)을 읽지 못했습니다. 따옴표나 쉼표가 빠지지 않았는지 확인해 주세요."));
    return;
  }

  document.title = CONFIG.appName;
  document.getElementById("app-name").textContent = CONFIG.appName;
  if (CONFIG.teacherName) {
    const tag = document.getElementById("teacher-name");
    tag.textContent = CONFIG.teacherName;
    tag.hidden = false;
  }

  // 바탕색을 칠하고, 밝은 색이면 제목 글자를 어둡게 바꿉니다.
  const root = document.documentElement;
  root.style.setProperty("--board", CONFIG.backgroundColor);
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
  if (r * 0.299 + g * 0.587 + b * 0.114 > 150) root.style.setProperty("--on-board", "#1d2621");

  function makeCard(tool) {
    const item = make("li", "peg");
    const ready = tool.ready !== false;
    const card = make(ready ? "a" : "div", ready ? "card" : "card card-waiting");
    card.dataset.snap = "";

    if (ready) {
      card.href = tool.url;
      if (/^https?:/i.test(tool.url)) {
        card.target = "_blank";
        card.rel = "noopener";
      }
    }

    const icon = make("span", "icon", tool.icon);
    icon.setAttribute("aria-hidden", "true");
    const words = make("span", "words");
    words.append(make("strong", "", tool.name));
    if (tool.desc) words.append(make("span", "desc", tool.desc));
    if (!ready) words.append(make("span", "waiting", "준비 중"));
    card.append(icon, words);
    item.append(card);
    return item;
  }

  function makeGroup(group) {
    const section = make("section");
    const heading = make("div", "heading");
    heading.dataset.snap = "";
    heading.append(make("h2", "", group.name));
    const list = make("ul", "tools");
    list.append(...group.tools.map(makeCard));
    section.append(heading, list);
    return section;
  }

  // 고리가 늘 구멍에 걸리도록 높이를 구멍 간격의 배수로 맞춥니다.
  function snapToHoles() {
    const items = [...document.querySelectorAll("[data-snap]")];
    items.forEach((el) => { el.style.minHeight = ""; });
    const heights = items.map((el) => {
      // 카드는 같은 줄에서 늘어나므로 내용의 높이를 기준으로 잽니다.
      el.style.alignSelf = "start";
      return el.getBoundingClientRect().height;
    });
    items.forEach((el, i) => {
      el.style.alignSelf = "";
      el.style.minHeight = Math.ceil((heights[i] - 0.5) / HOLE_GAP) * HOLE_GAP + "px";
    });
  }
  snapToHoles();
  window.addEventListener("resize", snapToHoles);

  window.showTools = function () {
    groupsBox.replaceChildren(...CONFIG.toolGroups.map(makeGroup));
    groupsBox.hidden = false;
    snapToHoles();
  };

  window.hideTools = function () {
    groupsBox.replaceChildren();
    groupsBox.hidden = true;
    snapToHoles();
  };
})();
