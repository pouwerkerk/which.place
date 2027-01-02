import { savedRuns } from "./saved-runs.ts";
import type { Browser, Locator } from "playwright";
import { checkFade, waitForFade } from "./scroll-fade.ts";
import assert from "node:assert/strict";
import countries from "world-countries";
import { flagName } from "@johnmorrisdotca/hata/names";
import { provinceIds, zone } from "./expected-pages.ts";

const allCanada = "Canada";

// Read the artwork itself so the test can play a randomly shuffled round
// without exposing the right answer in the accessible button name.
async function flagCode(image: Locator) {
  return image.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const svg = await (await fetch(img.currentSrc)).text();
    const root = new DOMParser().parseFromString(
      svg,
      "image/svg+xml",
    ).documentElement;
    return (root.getAttribute("data-flag") ??
      root.getAttribute("data-hata"))!.toUpperCase();
  });
}

export async function checkFlags(browser: Browser, url: string) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    timezoneId: zone,
  });
  page.setDefaultTimeout(6000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const click = (name: string) => button(name).click();
  // The home page's welcome repeats a few link names.
  const follow = (name: string) =>
    page
      .getByRole("link", { name, exact: true })
      .and(page.locator("a:not(.welcome a)"))
      .click();
  const scores = () => savedRuns(page);
  const choices = page.locator(".flag-grid img");
  const toast = page.locator(".flag-toast");
  const delay = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  async function openDelays() {
    await click("Round options");
    const toggle = button("Auto-advance");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.equal(await page.getByRole("combobox").count(), 0);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    assert.equal(await page.getByRole("combobox").count(), 3);
  }
  async function changeDelay(kind: string, value: string) {
    await openDelays();
    await delay(kind).selectOption(value);
    await click("Close");
  }
  const countdown = page.locator(".flag-footer .advance");
  const pie = countdown.locator("i");
  const progress = page.getByRole("progressbar", { name: "Flags attempted" });
  const segments = () =>
    progress
      .locator("span")
      .evaluateAll((items) =>
        items.map((item) => getComputedStyle(item).backgroundColor),
      );
  const green = "rgb(132, 237, 170)";
  const red = "rgb(255, 151, 139)";
  const choose = async (name: string, practice = false) => {
    await click("Choose flag set");
    if (practice) await click("Practice");
    await page.locator(".picker .maps a").filter({ hasText: name }).click();
  };
  await page.goto(url + "#flags");
  await choices.first().waitFor();
  assert.equal(await choices.count(), 6);
  assert.equal(await progress.getAttribute("aria-valuemax"), "194");
  await openDelays();
  assert.equal(await delay("Correct answer").inputValue(), "0");
  assert.equal(await delay("Wrong answer").inputValue(), "3");
  assert.equal(await delay("Skip").inputValue(), "0");
  await click("Auto-advance");
  assert.equal(await page.getByRole("combobox").count(), 0);
  await click("Close");
  await choose("Africa");
  assert.equal(await progress.getAttribute("aria-valuemax"), "54");
  await choose("United States");
  assert.equal(await progress.getAttribute("aria-valuemax"), "50");
  await choose(allCanada);
  const answerIndex = async (allowed?: string[]) => {
    const names = await Promise.all(
      (await choices.all()).map(async (img) => {
        const id = await flagCode(img);
        if (allowed) assert.ok(allowed.includes(id), id);
        return (
          countries.find((c) => c.cca2 === id)?.name.common ?? flagName(id)
        );
      }),
    );
    assert.equal(new Set(names).size, 6);
    const i = names.indexOf(
      await page.locator(".flag-prompt h2").textContent(),
    );
    assert.notEqual(i, -1);
    return i;
  };
  const prompt = page.locator(".flag-prompt h2");
  const initial = await prompt.textContent();
  await page.keyboard.press(String(1 + (await answerIndex())));
  assert.equal(await toast.textContent(), "Correct · " + initial);
  const following = await prompt.textContent();
  assert.notEqual(following, initial);
  await click("Skip");
  assert.equal(await toast.textContent(), "Saved for later");
  assert.notEqual(await prompt.textContent(), following);

  // Exercise countdowns with an existing player's saved two-second timing.
  await page.evaluate(() =>
    localStorage.setItem("which.place.flags.autoAdvance", "2"),
  );
  await page.reload();
  await choose(allCanada);
  await page.keyboard.press(String(1 + (await answerIndex())));
  await page.locator(".flag-grid .right").waitFor();
  assert.match((await countdown.textContent()) ?? "", /2s/);
  await countdown.filter({ hasText: "1s" }).waitFor();
  const fraction = await pie.evaluate((el) =>
    Number(el.style.getPropertyValue("--left")),
  );
  assert.ok(fraction > 0 && fraction <= 0.5);
  await click("Pause");
  await click("Resume round");
  assert.match((await countdown.textContent()) ?? "", /1s/);
  await button("Skip").waitFor();
  const deferred = await prompt.textContent();
  assert.ok(deferred);
  await click("Skip");
  assert.equal(await prompt.textContent(), deferred);
  assert.equal(
    await page.locator(".flag-grid .right, .flag-grid .wrong").count(),
    0,
  );
  assert.equal(await page.locator(".flag-grid :disabled").count(), 6);
  await pie.click();
  assert.notEqual(await prompt.textContent(), deferred);
  assert.equal(await page.locator(".flag-grid :disabled").count(), 0);
  assert.equal(await progress.getAttribute("aria-valuenow"), "1");
  assert.deepEqual(await segments(), [green]);
  assert.equal(
    await page.locator(".flag-stats [aria-label='1 in a row']").count(),
    1,
  );
  await click("Pause");
  assert.equal(await choices.count(), 0);
  await click("Give up");
  await page.keyboard.press("Escape");
  assert.equal(await choices.count(), 0);
  await click("Resume round");
  await choices.nth(((await answerIndex()) + 1) % 6).click();
  await page.locator(".flag-grid .wrong").waitFor();
  assert.deepEqual(await segments(), [green, red]);
  assert.equal(
    await progress.getAttribute("aria-valuetext"),
    "2 of 10 attempted, 1 correct, 1 wrong",
  );
  assert.match((await countdown.textContent()) ?? "", /3s/);
  assert.match(
    await page.locator(".flag-footer").innerText(),
    /Not quite .*You chose/,
  );
  await button("Skip").waitFor();
  await click("Skip");
  await countdown.waitFor();
  await button("Skip").waitFor();
  await follow("Maps");
  await click("Cancel");
  assert.equal(await progress.getAttribute("aria-valuenow"), "2");
  await click("Round options");
  await click("Finish & show answers");
  await click("Cancel");
  await click("Pause");
  await click("Give up");
  await click("Finish");
  await page.locator(".flag-end").waitFor();
  assert.deepEqual(await segments(), [green, red]);
  await page.getByRole("list", { name: "Review answers" }).waitFor();
  await checkFade(page, ".flag-review");
  const [first] = await scores();
  assert.equal(first.modeId, "flags-CA-match");
  assert.equal(first.found, 1);
  assert.equal(first.revealed, 1);
  assert.equal(first.total, 10);
  assert.ok(first.elapsedMs !== null && first.elapsedMs > 0);
  assert.match(
    await page
      .locator(".flag-review li")
      .filter({ hasText: deferred })
      .innerText(),
    /Unplayed/,
  );
  await click("Retry 1 missed");
  assert.equal(await progress.getAttribute("aria-valuemax"), "1");
  assert.deepEqual(await segments(), []);
  assert.equal(await button("Skip").count(), 0);
  await answerIndex();
  await follow("Maps");
  await page.locator("#guess:enabled").waitFor({ timeout: 15000 });
  await page.fill("#guess", "Ontario");
  await follow("Flags");
  await click("Change game");
  await page.setViewportSize({ width: 390, height: 844 });
  await choose(allCanada, true);
  await click("Type");
  const input = page.locator(".flag-form input");
  const skipped = [];
  for (let i = 0; i < 2; i++) {
    skipped.push(await flagCode(page.locator(".flag-prompt img")));
    await input.fill("unfinished");
    await click("Skip");
    assert.equal(await input.inputValue(), "");
    assert.equal(await progress.getAttribute("aria-valuenow"), "0");
    assert.equal(await input.isEditable(), false);
    assert.equal(
      await page.locator(".flag-footer [role=status]").textContent(),
      "Saved for later",
    );
    assert.equal(await flagCode(page.locator(".flag-prompt img")), skipped[i]);
    if (i === 0) await page.keyboard.press("Enter");
    else await pie.click();
    assert.ok(await input.isEditable());
  }
  const seen = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const id = await flagCode(page.locator(".flag-prompt img"));
    assert.ok(id.startsWith("CA-") && !seen.has(id));
    seen.add(id);
    if (i === 9) {
      assert.deepEqual([...seen].slice(-2), skipped);
      await click("Finish round");
      await click("Cancel");
    }
    await input.fill(
      i === 0 ? "Wrong" : id === "CA-QC" ? "Québec" : id.slice(3).toLowerCase(),
    );
    await input.press("Enter");
    if (i === 1) await pie.click();
    else if (i < 9) await click("Next");
  }
  await page.locator(".flag-end").waitFor();
  assert.equal(await page.locator(".flag-review li").count(), 10);
  assert.deepEqual(await segments(), [red, ...Array(9).fill(green)]);
  const [second] = await scores();
  assert.equal(second.modeId, "flags-CA-type");
  assert.equal(second.found, 9);
  assert.equal(second.elapsedMs, null);
  await click("Play 3 bonus questions");
  const extras = [];
  for (let i = 0; i < 3; i++) {
    const code = await flagCode(page.locator(".flag-prompt img"));
    extras.push(code);
    await input.fill(code.slice(3));
    await input.press("Enter");
    if (i < 2) await click("Next");
  }
  assert.deepEqual(extras.sort(), ["CA-NT", "CA-NU", "CA-YT"]);
  await page.getByText("Bonus · 3 of 3 correct").waitFor();
  assert.deepEqual((await scores())[0], second);
  await click("Retry 1 missed");
  const missed = await flagCode(page.locator(".flag-prompt img"));
  assert.equal(missed, [...seen][0]);
  await input.fill(flagName(missed)!);
  await input.press("Enter");
  await page.locator(".flag-end").waitFor();
  const [retry] = await scores();
  assert.equal(retry.kind, "retry");
  assert.equal(retry.found, 1);
  await waitForFade(page, ".flag-review", false);
  await page.reload();
  await click("Round options");
  await click("Run history");
  assert.equal(await page.locator(".runs summary").count(), 3);
  await page.getByLabel("Filter by game").selectOption(first.modeId);
  assert.equal(await page.locator(".runs summary").count(), 1);
  await click("Close history");

  // Existing players keep their timing for correct answers and skips only.
  await page.evaluate(() =>
    localStorage.setItem("which.place.flags.autoAdvance", "4"),
  );
  // A reload would return to Canada in Type, which the address now records.
  assert.equal(new URL(page.url()).pathname, "/flags/canada/");
  assert.equal(new URL(page.url()).search, "?style=type");
  await page.goto(url + "flags/world/");
  await openDelays();
  assert.equal(await delay("Correct answer").inputValue(), "4");
  assert.equal(await delay("Wrong answer").inputValue(), "3");
  assert.equal(await delay("Skip").inputValue(), "4");
  await click("Close");
  await changeDelay("Skip", "5");
  await click("Skip");
  assert.match((await countdown.textContent()) ?? "", /5s/);
  const pending = await prompt.textContent();
  await changeDelay("Skip", "0");
  assert.notEqual(await prompt.textContent(), pending);
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await changeDelay("Correct answer", "0");
  await changeDelay("Wrong answer", "manual");
  await page.reload();
  await openDelays();
  assert.equal(await delay("Correct answer").inputValue(), "0");
  assert.equal(await delay("Wrong answer").inputValue(), "manual");
  assert.equal(await delay("Skip").inputValue(), "0");
  await click("Close");
  await choose(allCanada);
  const firstPrompt = await prompt.textContent();
  await click("Skip");
  const secondPrompt = await prompt.textContent();
  assert.notEqual(secondPrompt, firstPrompt);
  assert.equal(await toast.textContent(), "Saved for later");
  assert.equal(await toast.locator("img").count(), 0);
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await page.keyboard.press(String(1 + (await answerIndex())));
  assert.notEqual(await prompt.textContent(), secondPrompt);
  assert.equal(await toast.textContent(), "Correct · " + secondPrompt);
  assert.equal(await progress.getAttribute("aria-valuenow"), "1");
  assert.equal(await countdown.count(), 0);
  const thirdPrompt = await prompt.textContent();
  const other = choices.nth(((await answerIndex()) + 1) % 6);
  const chosen = flagName(await flagCode(other));
  await other.click();
  await page.locator(".flag-grid .wrong").waitFor();
  assert.equal(await countdown.count(), 0);
  assert.equal(await toast.count(), 0);
  await changeDelay("Wrong answer", "0");
  assert.notEqual(await prompt.textContent(), thirdPrompt);
  assert.equal(
    await toast.locator("strong").textContent(),
    "Not quite · " + thirdPrompt,
  );
  assert.equal(
    await toast.locator("small").textContent(),
    "You chose " + chosen,
  );
  assert.equal(flagName(await flagCode(toast.locator("img"))), thirdPrompt);
  assert.equal(await progress.getAttribute("aria-valuenow"), "2");

  await click("Type");
  await click("Change game");
  const image = page.locator(".flag-prompt img");
  const id = await flagCode(image);
  await input.fill(flagName(id)!);
  await input.press("Enter");
  assert.notEqual(await flagCode(image), id);
  assert.ok(await input.isEditable());
  assert.equal(await progress.getAttribute("aria-valuenow"), "1");
  const actual = await flagCode(image);
  await input.fill("Atlantis");
  await input.press("Enter");
  assert.notEqual(await flagCode(image), actual);
  assert.equal(await input.inputValue(), "");
  assert.ok(await input.isEditable());
  assert.equal(
    await toast.locator("strong").textContent(),
    "Not quite · " + flagName(actual),
  );
  assert.equal(
    await toast.locator("small").textContent(),
    "You typed Atlantis",
  );
  await toast.waitFor({ state: "hidden" });
  await changeDelay("Skip", "manual");
  const beforeSkip = await flagCode(image);
  await click("Skip");
  assert.equal(await countdown.count(), 0);
  assert.equal(await flagCode(image), beforeSkip);
  await click("Next");
  assert.notEqual(await flagCode(image), beforeSkip);

  // Miss the last province, then check all six choices on the one-card retry.
  const provinceUrl = url + "flags/canada-provinces/";
  await page.goto(provinceUrl);
  await progress.waitFor();
  assert.equal(await progress.getAttribute("aria-valuemax"), "10");
  const prompts = [];
  for (let i = 0; i < 10; i++) {
    prompts.push(await prompt.innerText());
    const correct = await answerIndex(provinceIds);
    await choices.nth(i === 9 ? (correct + 1) % 6 : correct).click();
  }
  assert.deepEqual(
    prompts.toSorted(),
    provinceIds.map((id) => flagName(id)).sort(),
  );
  const recap = page.locator(".flag-end h2");
  assert.equal(await recap.innerText(), "9 of 10 correct");
  assert.equal(await page.locator(".flag-review li").count(), 10);
  await click("Retry 1 missed");
  assert.equal(await prompt.innerText(), prompts.at(-1));
  await choices.nth(await answerIndex(provinceIds)).click();
  assert.equal(await recap.innerText(), "1 of 1 correct");

  // Open Type directly. Both full names and postal abbreviations still count.
  await page.goto(provinceUrl + "?mode=practice&style=type");
  const province = page.getByRole("textbox", {
    name: "Name the province",
    exact: true,
  });
  const typed = [];
  for (let i = 0; i < 10; i++) {
    const code = await flagCode(image);
    typed.push(code);
    await province.fill(i % 2 ? flagName(code)! : code.slice(3).toLowerCase());
    await province.press("Enter");
  }
  assert.deepEqual(typed.sort(), provinceIds);
  assert.equal(await recap.innerText(), "10 of 10 correct");
  const [typeRun, matchRetry, matchRun] = await scores();
  assert.equal(typeRun.modeId, "flags-CA-provinces-type");
  assert.equal(matchRun.modeId, "flags-CA-provinces-match");
  assert.equal(matchRetry.modeId, matchRun.modeId);
  assert.equal(matchRetry.kind, "retry");
  await page.reload();
  await click("Round options");
  await click("Run history");
  const filter = page.getByLabel("Filter by game");
  await filter.selectOption({ label: "Canadian provincial flags · Match" });
  const results = page.locator(".runs summary strong");
  assert.deepEqual(await results.allTextContents(), ["1 / 1", "9 / 10"]);
  await filter.selectOption({ label: "Flags of Canada · Match" });
  assert.deepEqual(await results.allTextContents(), ["1 / 10"]);
  await click("Close history");

  // Start a fresh Hard round with one missed flag.
  await page.evaluate(() => localStorage.clear());
  await page.goto(url + "flags/world/");
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "false");
  await click("Hard");
  assert.match(page.url(), /difficulty=hard/);
  await page.reload();
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  const hardSkipped = await prompt.textContent();
  await click("Skip");
  assert.equal(await toast.textContent(), "Saved for later");
  assert.notEqual(await prompt.textContent(), hardSkipped);
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await click("Hard");
  await click("Cancel");
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  const hardMissed = await prompt.textContent();
  await choices.nth(((await answerIndex()) + 1) % 6).click();
  await countdown.click();
  await click("Round options");
  await click("Finish & show answers");
  await click("Finish");
  await click("Retry 1 missed");
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  assert.equal(await prompt.textContent(), hardMissed);
  assert.equal(await choices.count(), 6);
  await choices.nth(await answerIndex()).click();
  await page.locator(".flag-end").waitFor();
  const [hardRetry, hardRound] = await scores();
  assert.equal(hardRetry.modeId, "flags-world-match-hard");
  assert.equal(hardRound.modeId, hardRetry.modeId);
  assert.equal(hardRetry.kind, "retry");
  assert.equal(hardRetry.found, 1);
  await click("Type");
  assert.equal(await button("Hard").count(), 0);
  assert.ok(!page.url().includes("difficulty"));

  await page.goto(url + "flags/us-states/?difficulty=hard");
  await choices.first().waitFor();
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  await click("Type");
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  assert.match(page.url(), /style=type&difficulty=hard/);
  await choose(allCanada);
  assert.equal(await button("Hard").count(), 0);
  assert.ok(!page.url().includes("difficulty"));
  assert.deepEqual(errors, []);
  await page.close();
}
