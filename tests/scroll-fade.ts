import type { Page } from "playwright";
// Wait for ResizeObserver and scroll handlers, including after a dialog opens.
export async function waitForFade(
  page: Page,
  selector: string,
  visible: boolean,
) {
  await page.waitForFunction(
    ({ selector, visible }) => {
      const list = document.querySelector(selector);
      if (!list?.clientHeight) return false;
      const style = getComputedStyle(list);
      const fade = parseFloat(style.getPropertyValue("--scroll-fade"));
      return visible ? fade > 0 && style.maskImage !== "none" : fade === 0;
    },
    { selector, visible },
    { timeout: 3000 },
  );
}

export async function checkFade(page: Page, selector: string) {
  const list = page.locator(selector);
  await waitForFade(page, selector, true);
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await waitForFade(page, selector, false);
  await list.evaluate((el) => (el.scrollTop = 0));
  await waitForFade(page, selector, true);
}
