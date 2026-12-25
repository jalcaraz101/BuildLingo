import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderApp, student, vocabulary } from "./test/render";

const answerFor = (heading: string) => vocabulary.find((term) => heading.includes(`“${term.en}”`))!.word;

async function answerQuestion(correct: boolean) {
  const heading = await screen.findByRole("heading", { name: /What is/ });
  const right = answerFor(heading.textContent!);
  const choices = within(heading.parentElement!).getAllByRole("button");
  const choice = choices.find((button) => (button.textContent === right) === correct)!;
  await userEvent.click(choice);
}

describe("guests", () => {
  it("browse and save cards without an account", async () => {
    renderApp("/");
    await userEvent.click(await screen.findByRole("button", { name: "Save · Metal stud" }));
    expect(localStorage.getItem("buildlingoSaved")).toBe("[1]");
    expect(screen.getByRole("button", { name: "Saved only (1)" })).toBeInTheDocument();
  });

  it("send search text and filters to the API", async () => {
    const queries: string[] = [];
    renderApp("/", { handlers: { "GET content/terms/": ({ query }) => { queries.push(query.toString()); return { count: 0, page: 1, pages: 1, results: [] }; } } });
    await userEvent.type(await screen.findByRole("searchbox"), "stud");
    await waitFor(() => expect(queries.at(-1)).toContain("q=stud"));
    expect(await screen.findByText(/No matching terms/)).toBeInTheDocument();
  });

  it("build a missed list from wrong answers", async () => {
    renderApp("/quiz");
    await answerQuestion(false);
    expect(await screen.findByText(/Review this answer/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("bl.quiz.missed.es")!)).toHaveLength(1);
    expect(screen.getByText("Question 1 · Score 0/1")).toBeInTheDocument();
  });

  it("finish a lesson quiz and keep the score", async () => {
    renderApp("/start");
    await userEvent.click(await screen.findByRole("button", { name: "Start First Lesson" }));
    await userEvent.click(screen.getByRole("button", { name: "Start quick quiz" }));
    await answerQuestion(true);
    await userEvent.click(await screen.findByRole("button", { name: "Next question" }));
    await answerQuestion(false);
    await userEvent.click(await screen.findByRole("button", { name: "See results" }));
    expect(screen.getByText("You answered 1 of 2 correctly.")).toBeInTheDocument();
    expect(localStorage.getItem("bl.apprentice.completed.es.first-day")).toBe("1 of 2");
  });

  it("complete a mission", async () => {
    renderApp("/practice");
    await userEvent.click(await screen.findByRole("button", { name: "Jobsite Missions" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Item 1/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Item 3/ }));
    await userEvent.click(screen.getByRole("button", { name: "Check choices" }));
    expect(screen.getByText(/Try again. Explained/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("buildlingoMissionReview")!)).toEqual([2, 3]);
    await userEvent.click(screen.getByRole("checkbox", { name: /Item 3/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Item 2/ }));
    await userEvent.click(screen.getByRole("button", { name: "Check choices" }));
    await userEvent.click(screen.getByRole("button", { name: "Choose a reply" }));
    await userEvent.click(screen.getByRole("radio", { name: "Correcta" }));
    await userEvent.click(screen.getByRole("button", { name: "Check reply" }));
    expect(screen.getByRole("heading", { name: "Mission complete" })).toBeInTheDocument();
  });

  it.each(["/progress", "/instructor", "/admin", "/handouts"])("are sent to sign in from %s", async (path) => {
    renderApp(path);
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("signed-in students", () => {
  it.each(["/admin", "/instructor", "/handouts"])("cannot open %s", async (path) => {
    renderApp(path, { user: student });
    expect(await screen.findByRole("heading", { name: "Not available" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Accounts" })).not.toBeInTheDocument();
  });

  it("have answers graded by the server", async () => {
    const { calls } = renderApp("/quiz", {
      user: student,
      handlers: { "POST progress/answers/": () => ({ correct: true, correct_answer: "From server", attempt: null }) },
    });
    await answerQuestion(false);
    expect(await screen.findByText("Correct!")).toBeInTheDocument();
    expect(calls.find((call) => call.path === "progress/answers/")?.body).toMatchObject({ language: "es" });
    expect(localStorage.getItem("bl.quiz.missed.es")).toBeNull();
  });

  it("can retry when an answer fails to save", async () => {
    renderApp("/quiz", { user: student, handlers: { "POST progress/answers/": () => new Response("{}", { status: 503 }) } });
    await answerQuestion(true);
    expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next question" })).toBeDisabled();
  });

  it("are asked before guest progress is merged", async () => {
    localStorage.setItem("buildlingoSaved", "[1,2]");
    const { calls } = renderApp("/", { user: student });
    await userEvent.click(await screen.findByRole("button", { name: "Add to my account" }));
    await waitFor(() => expect(localStorage.getItem("buildlingoSaved")).toBeNull());
    expect(calls.find((call) => call.path === "progress/import/")?.body).toMatchObject({ saved: [1, 2] });
  });
});

it("shows server validation next to the field", async () => {
  renderApp("/register", {
    handlers: {
      "POST auth/register/": () =>
        Response.json({ code: "invalid", detail: "Check the highlighted fields.", fields: { email: ["Already used."] } }, { status: 400 }),
    },
  });
  await userEvent.type(await screen.findByLabelText("First name"), "Ana");
  await userEvent.type(screen.getByLabelText("Last name"), "Torres");
  await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "a-long-passphrase");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByText("Already used.")).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Already used.");
});

describe("five clicks on the logo", () => {
  const locked = { "POST auth/five-clicks/": () => new Response("{}", { status: 404 }) };
  const clickLogo = async (times: number) => {
    const logo = await screen.findByRole("link", { name: "BuildLingo home" });
    for (let i = 0; i < times; i++) await userEvent.click(logo);
  };

  it("ask a guest for an admin sign-in, but four clicks don't", async () => {
    renderApp("/help", { handlers: locked });
    await clickLogo(4);
    expect(screen.queryByRole("heading", { name: "Admin sign in" })).not.toBeInTheDocument();
    await clickLogo(1);
    expect(await screen.findByRole("heading", { name: "Admin sign in" })).toBeInTheDocument();
  });

  it("don't let a student in", async () => {
    renderApp("/help", { user: student, handlers: locked });
    await clickLogo(5);
    expect(await screen.findByText(/isn’t an admin account/)).toBeInTheDocument();
  });

  it("take a signed-in admin straight to the admin area", async () => {
    renderApp("/help", { user: { ...student, role: "admin" } });
    await clickLogo(5);
    expect(await screen.findByRole("heading", { name: "Admin Overview" })).toBeInTheDocument();
  });

  it("open admin without a password where the site allows it", async () => {
    const admin = { ...student, role: "admin" as const };
    renderApp("/help", { handlers: { "POST auth/five-clicks/": () => ({ user: admin }) } });
    await clickLogo(5);
    expect(await screen.findByRole("heading", { name: "Admin Overview" })).toBeInTheDocument();
  });
});

describe("interpreter on a phone", () => {
  const glossary = [{ en: ["Metal stud"], es: ["Montante metálico"] }];

  it("shows and speaks a sentence translated by the server, with trade terms", async () => {
    const spoken: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; volume = 1; constructor(text: string) { this.text = text; } });
    vi.stubGlobal("speechSynthesis", { getVoices: () => [], cancel: () => {}, speak: ({ text }: { text: string }) => spoken.push(text.trim()) });
    Element.prototype.scrollIntoView = () => {};
    const { calls } = renderApp("/interpreter", { handlers: {
      "GET content/glossary/": () => glossary,
      "POST content/translate/": () => ({ text: "Traiga los montantes.", source: "en" }),
    } });
    await userEvent.type(await screen.findByLabelText("Message"), "Bring the metal studs");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    expect(await screen.findByText("Traiga los montantes.")).toBeInTheDocument();
    expect(screen.getByText("Montante metálico")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open Google Translate" })).not.toBeInTheDocument();
    expect(spoken).toContain("Traiga los montantes.");
    expect(calls.find(({ path }) => path === "content/translate/")!.body).toMatchObject({ source: "auto", target: "es" });
  });
});
