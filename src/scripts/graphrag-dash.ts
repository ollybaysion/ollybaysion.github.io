/**
 * GraphRAG 대시보드의 손길 — 가리킨 것의 풍선, 논문의 차례, 좁은 화면의 서랍, 밝기, 관계도.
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
 * 좁은 화면의 서랍(메뉴)과 차례 — 둘 다 팝오버다. 여닫기 · 바깥을 눌러 닫기 · Esc 는 브라우저가 맡는다.
 * 여기서는 세 가지만 한다: 열릴 때 지금 보는 줄을 가운데로 굴리고, 차례에서 절을 고르면 차례를 닫고,
 * 화면이 넓어져 제자리에 서게 되면 열린 것을 닫는다.
 */
const sheets = [...document.querySelectorAll<HTMLElement>("[data-g-sheet]")];

/** 열려 있으면 닫는다. 팝오버를 모르는 브라우저에서는 아무 일도 하지 않는다. */
function closeSheet(sheet: HTMLElement): void {
  if (typeof sheet.hidePopover !== "function") return;
  if (sheet.matches(":popover-open")) sheet.hidePopover();
}

for (const sheet of sheets) {
  sheet.addEventListener("toggle", (event) => {
    if ((event as ToggleEvent).newState !== "open") return;
    const here = sheet.querySelector<HTMLElement>("[aria-current]");
    if (!here) return;
    const top =
      here.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
    sheet.scrollTop += top - (sheet.clientHeight - here.offsetHeight) / 2;
  });
}

const tocSheet = document.querySelector<HTMLElement>(".g-toc");
tocSheet?.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a")) {
    closeSheet(tocSheet);
  }
});

// 메뉴는 861px 부터, 차례는 1181px 부터 제자리에 선다(styles/graphrag.css 의 값과 같다).
for (const [selector, query] of [
  [".g-side", "(min-width: 861px)"],
  [".g-toc", "(min-width: 1181px)"],
] as const) {
  const sheet = document.querySelector<HTMLElement>(selector);
  const wide = window.matchMedia(query);
  wide.addEventListener("change", () => {
    if (sheet && wide.matches) closeSheet(sheet);
  });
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

/**
 * 관계도 — 연구 하나를 가리키거나 누르면 그 연구에 이어진 선과 연구만 남긴다.
 * 누른 연구는 다시 누르거나 빈 곳을 누르거나 Esc 를 누를 때까지 남는다.
 * 선의 종류(견준 관계 · 인용 관계)는 단추가 바꾼다.
 */
const net = document.querySelector<HTMLElement>("[data-net]");

if (net) {
  const nodes = [...net.querySelectorAll<SVGGElement>("[data-net-node]")];
  const paths = [...net.querySelectorAll<SVGPathElement>(".g-net-edges path")];
  const infos = [...net.querySelectorAll<HTMLElement>("[data-net-for]")];
  const none = net.querySelector<HTMLElement>("[data-net-none]");
  const modes = [...net.querySelectorAll<HTMLButtonElement>("[data-net-kind]")];

  /** 눌러서 붙들어 둔 연구와 지금 보이는 연구. */
  let pinned: string | null = null;
  let current: string | null = null;

  const show = (id: string | null) => {
    current = id;
    const kind = net.dataset.netMode;
    const near = new Set<string>();

    for (const path of paths) {
      const live = path.parentElement?.dataset.kind === kind;
      const out = live && path.dataset.from === id;
      const into = live && path.dataset.to === id;
      path.classList.toggle("is-out", out);
      path.classList.toggle("is-in", into);
      if (out && path.dataset.to) near.add(path.dataset.to);
      if (into && path.dataset.from) near.add(path.dataset.from);
    }

    for (const node of nodes) {
      const nodeId = node.dataset.netNode;
      node.classList.toggle("is-on", nodeId === id);
      node.classList.toggle(
        "is-near",
        nodeId !== undefined && near.has(nodeId),
      );
      node.setAttribute("aria-pressed", String(nodeId === pinned));
    }

    for (const info of infos) info.hidden = info.dataset.netFor !== id;
    if (none) none.hidden = id !== null;
    net.toggleAttribute("data-net-active", id !== null);
  };

  const pin = (id: string | null) => {
    pinned = id;
    show(id);
  };

  for (const node of nodes) {
    const id = node.dataset.netNode;
    if (!id) continue;

    node.addEventListener("pointerenter", () => show(id));
    node.addEventListener("pointerleave", () => show(pinned));
    node.addEventListener("focus", () => show(id));
    node.addEventListener("blur", () => show(pinned));
    node.addEventListener("click", (event) => {
      event.stopPropagation();
      pin(pinned === id ? null : id);
    });
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pin(pinned === id ? null : id);
      if (pinned === null) show(id);
    });
  }

  net.querySelector("svg")?.addEventListener("click", () => pin(null));
  net.addEventListener("keydown", (event) => {
    if (event.key === "Escape") pin(null);
  });

  for (const button of modes) {
    button.addEventListener("click", () => {
      net.dataset.netMode = button.dataset.netKind ?? "baselines";
      for (const other of modes) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      show(current);
    });
  }
}
