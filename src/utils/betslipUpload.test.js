import {prepareBetslipUpload} from "./betslipUpload";

const now = new Date("2026-12-08T22:01:00.000Z"); // Dec 9 in South Africa.
const betId = "2026/12/07 - 123";

test("normalizes valid dates and separates late originals from retrospective and live rows", () => {
  const upload = prepareBetslipUpload(
    [{date: "07-Dec"}, {date: "2026/12/08"}, {date: "2026-12-09T18:00:00Z"}],
    betId,
    {now, generatedAt: "2026-12-07T12:00:00.000Z"},
  );
  expect(upload).toMatchObject({
    lateOriginal: 1, retrospective: 1,
    rows: [
      {date: "2026-12-07", capture_kind: "retrospective"},
      {date: "2026-12-08", capture_kind: "late_original"},
      {date: "2026-12-09", capture_kind: "live"},
    ],
  });
});

test.each([null, "", "2026-02-30", "08-Foo", "2026-12-08Tgarbage", 46236])(
  "rejects missing or invalid dates (%p) even with an original timestamp",
  date => expect(() => prepareBetslipUpload([{date}], betId, {
    now, generatedAt: "2026-12-01T12:00:00.000Z",
  })).toThrow("missing or invalid fixture date at row 1"),
);

test.each([undefined, "invalid", "2026-12-10T00:00:00.000Z"])(
  "classifies a past fixture with missing or invalid provenance (%p) as retrospective",
  generatedAt => {
    const upload = prepareBetslipUpload([{date: "2026-12-07", capture_kind: "live"}], betId, {now, generatedAt});
    expect(upload).toMatchObject({lateOriginal: 0, retrospective: 1, generatedAt: null,
      rows: [{capture_kind: "retrospective"}]});
  },
);
