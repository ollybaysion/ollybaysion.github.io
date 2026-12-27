/**
 * GraphRAG 대시보드의 손길 — 가리킨 것의 풍선 하나.
 *
 * 표의 칸에서는 값이 글로도 적혀 있고, 풍선은 그 칸이 무엇이고 기준과 얼마나 다른지를 다시 말한다.
 * 방법의 흐름에서는 단계의 이름만 서 있고, 풍선이 그 단계가 하는 일을 말한다. 그래서 풍선은
 * 손끝뿐 아니라 초점(Tab · 터치)으로도 뜬다. 같은 글이 그 단계의 `aria-label`에도 있다.
 * 풍선을 낼 곳은 `data-tip`(값 · 이름) · `data-tip-label`(이름) · `data-tip-note`(덧붙임)를 단다.
 */

/** 풍선과 가리킨 자리 사이의 틈. */
const GAP = 14;

const tip = document.createElement("div");
tip.className = "g-tip";
tip.hidden = true;

const value = document.createElement("strong");
const label = document.createElement("span");
const note = document.createElement("span");
tip.append(value, label, note);
document.body.append(tip);

/** 지금 풍선이 가리키는 곳. */
let shown: HTMLElement | null = null;

/** 사건이 일어난 자리에서 풍선을 낼 곳을 찾는다. */
function holder(event: Event): HTMLElement | null {
  return event.target instanceof Element
    ? event.target.closest<HTMLElement>("[data-tip]")
    : null;
}

function show(target: HTMLElement): void {
  if (target === shown) return;
  shown = target;
  // 값은 자료에서 온 글이다 — 태그로 풀지 않고 글자로만 넣는다.
  value.textContent = target.dataset.tip ?? "";
  label.textContent = target.dataset.tipLabel ?? "";
  note.textContent = target.dataset.tipNote ?? "";
  tip.hidden = false;
}

/** 풍선을 (x, y)의 오른쪽 아래에 둔다. 화면 밖으로 나가면 안쪽으로 당긴다. */
function place(x: number, y: number): void {
  const box = tip.getBoundingClientRect();
  const left = Math.min(x + GAP, window.innerWidth - box.width - 8);
  const below = y + GAP + box.height <= window.innerHeight;
  const top = below ? y + GAP : y - GAP - box.height;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}

function hide(): void {
  if (!shown) return;
  shown = null;
  tip.hidden = true;
}

document.addEventListener("pointermove", (event) => {
  const target = holder(event);
  if (!target) {
    hide();
    return;
  }
  show(target);
  place(event.clientX, event.clientY);
});

// 초점 — 풍선이 그 자리의 왼쪽 아래 모서리에 붙는다.
document.addEventListener("focusin", (event) => {
  const target = holder(event);
  if (!target) return;
  show(target);
  const box = target.getBoundingClientRect();
  place(box.left - GAP, box.bottom - GAP + 6);
});
document.addEventListener("focusout", hide);

document.documentElement.addEventListener("pointerleave", hide);
window.addEventListener("scroll", hide, { passive: true });

/**
 * 논문의 차례 — 지금 읽는 절의 줄을 켠다.
 * 화면 위에서 3분의 1 선을 지난 절 가운데 맨 아래 것이 지금 읽는 절이다.
 */
const sections = [
  ...document.querySelectorAll<HTMLAnchorElement>(".g-toc a"),
].flatMap((link) => {
  const el = document.getElementById(link.hash.slice(1));
  return el ? [{ link, el }] : [];
});

function markSection() {
  const line = window.innerHeight / 3;
  let current = sections[0];
  for (const section of sections) {
    if (section.el.getBoundingClientRect().top <= line) current = section;
  }
  for (const { link } of sections) {
    if (link === current?.link) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}

if (sections.length > 0) {
  window.addEventListener("scroll", markSection, { passive: true });
  markSection();
}

/**
 * 밝기 — 머리 줄의 단추가 어두운 테마와 밝은 테마를 바꾼다.
 * 고른 값은 저장소에 담고, 다음에 열 때 틀(GraphragDash)의 머리 스크립트가 그리기 전에 건다.
 */
const THEME_KEY = "graphrag:theme";
const themeButton = document.querySelector<HTMLButtonElement>(
  "[data-g-theme-toggle]",
);

function labelTheme(theme: "dark" | "light") {
  themeButton?.setAttribute(
    "aria-label",
    theme === "light" ? "어두운 테마로 바꾸기" : "밝은 테마로 바꾸기",
  );
}

function setTheme(theme: "dark" | "light") {
  if (theme === "light") document.documentElement.dataset.gTheme = "light";
  else delete document.documentElement.dataset.gTheme;
  labelTheme(theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* 값을 못 담아도 화면은 바뀐다. */
  }
}

labelTheme(
  document.documentElement.dataset.gTheme === "light" ? "light" : "dark",
);
themeButton?.addEventListener("click", () => {
  setTheme(
    document.documentElement.dataset.gTheme === "light" ? "dark" : "light",
  );
});
