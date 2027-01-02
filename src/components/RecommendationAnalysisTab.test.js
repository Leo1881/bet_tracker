import { fireEvent, render, screen, within } from "@testing-library/react";
import RecommendationAnalysisTab from "./RecommendationAnalysisTab";

test("grades AVOID decisions by the recorded bet outcome and excludes them from pick accuracy", async () => {
  const originalFetch = global.fetch;
  const rows = [
    ["Adhyaksa", "AVOID", "Loss", null],
    ["Town", "Avoid (Blacklisted)", "Win", null],
    ["Athletic", "AVOID", "Push", null],
    ["Rovers", "AVOID", "", null],
    ["United", "Home Win", "Win", true],
    ["County", "Away Win", "Loss", null],
  ].map(([home_team, primary_recommendation, actual_result, system_prediction_accurate]) => ({
    home_team, primary_recommendation, actual_result, system_prediction_accurate,
    away_team: "City", bet_selection: "X2", bet_id: "slip-1", date: "2026-12-08",
  }));
  global.fetch = jest.fn(async url => ({
    ok: true, json: async () => url.endsWith("/bet-ids?status=1") ? [{bet_id:"slip-1", pending:1}] : rows,
  }));
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option", {name: /slip-1/});
    fireEvent.change(screen.getByRole("combobox"), {target: {value: "slip-1"}});
    const avoid = await screen.findByRole("region", {name: "AVOID recommendations"});
    const summary = within(screen.getByRole("region", {name: "Betslip summary"}));
    for (const [label, count] of [["Total Fixtures", "6"], ["Actual Recommendations", "2"], ["AVOID", "4"], ["⏳ Pending", "0"]]) {
      expect(summary.getByText(label).previousElementSibling.textContent).toBe(count);
    }
    expect(summary.getByText(/Unscorable picks included/)).toHaveTextContent("1");
    expect(within(avoid).getByText("1 of 2 bets lost after an AVOID recommendation (50.0%).")).toBeInTheDocument();
    expect(within(avoid).getAllByRole("definition").map(node => node.textContent)).toEqual(["1", "1", "2"]);
    expect(screen.getByText("100.0%")).toBeInTheDocument();
    expect(screen.getByText("AVOID helped")).toBeInTheDocument();
    expect(screen.getByText("AVOID missed")).toBeInTheDocument();
    fireEvent.change(screen.getAllByRole("combobox").at(-1), {target: {value: "avoid"}});
    expect(screen.queryByText("United vs City")).not.toBeInTheDocument();
    expect(screen.getByText("Adhyaksa vs City")).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test("switching slips grades the saved pick against a shared score and clears the previous loss", async () => {
  const originalFetch = global.fetch;
  const game = {home_team:"SC Braga", away_team:"Academico de Viseu FC", date:"2026-12-22",
    actual_home_score:3, actual_away_score:2, actual_result:null};
  global.fetch = jest.fn(async url => ({
    ok:true, json:async () => url.endsWith("/bet-ids?status=1") ? ["663", "664"].map(bet_id=>({bet_id,pending:0})) :
      url.endsWith("663") ? [{...game, bet_id:"663", primary_recommendation:"UNDER 4.5",
        system_prediction_accurate:false, system_primary_correct:false}] :
        [{...game, bet_id:"664", primary_recommendation:"AVOID", system_prediction_accurate:null}],
  }));
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option", {name:/663/});
    const select = screen.getByRole("combobox");
    fireEvent.change(select, {target:{value:"663"}});
    await screen.findByText(/Primary: UNDER 4.5/);
    expect(within(screen.getByRole("region", {name:"Betslip summary"})).getByText(/❌ Wrong/).previousElementSibling).toHaveTextContent("1");
    fireEvent.change(select, {target:{value:"664"}});
    await screen.findByText(/Primary: AVOID/);
    expect(screen.queryByText(/UNDER 4.5/)).toBeNull();
    expect(within(screen.getByRole("region", {name:"Betslip summary"})).getByText(/❌ Wrong/).previousElementSibling).toHaveTextContent("0");
    expect(screen.getByText("Actual Recommendations").previousElementSibling).toHaveTextContent("0");
  } finally {
    global.fetch = originalFetch;
  }
});

test("manual void completes a missing AVOID and undo reopens the slip", async () => {
  const originalFetch = global.fetch;
  const confirm = jest.spyOn(window,"confirm").mockReturnValue(true);
  let voided = false;
  global.fetch = jest.fn(async (url, options) => {
    if (url.endsWith("/void")) {
      const body = JSON.parse(options.body);
      expect(body).toEqual({bet_id:"675",id:91,voided:!voided});
      voided = body.voided;
      return {ok:true};
    }
    return {ok:true,json:async()=>url.includes("status=1") ?
      [{bet_id:"675", pending:voided ? 0 : 1},{bet_id:"674",pending:0}] :
      [{id:91,bet_id:"675",home_team:"A",away_team:"B",primary_recommendation:"AVOID",
        actual_result:voided ? "Void" : null,date:"2026-12-29"}]};
  });
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option",{name:/675.*1 pending/});
    expect(screen.getByText(/Update Outstanding Betslips/)).toHaveTextContent("(1)");
    fireEvent.change(screen.getByRole("combobox"),{target:{value:"675"}});
    fireEvent.click(await screen.findByText("Mark as Void"));
    await screen.findByRole("option",{name:/675.*Completed/});
    expect(screen.getByText(/Update Outstanding Betslips/)).toBeDisabled();
    expect(screen.queryByText("AVOID unscored")).toBeNull();
    fireEvent.click(await screen.findByText("Undo Void"));
    await screen.findByRole("option",{name:/675.*1 pending/});
    await screen.findByText("Mark as Void");
  } finally {
    confirm.mockRestore();
    global.fetch = originalFetch;
  }
});

test("bulk comparison sends only outstanding slips and keeps scoreless postponements", async () => {
  const originalFetch = global.fetch;
  const confirm = jest.spyOn(window,"confirm").mockReturnValue(true);
  const requests = [];
  const sheet = jest.spyOn(require("../utils/fetchSheetData"),"fetchSheetData").mockResolvedValue(
    ["674","675"].map(BET_ID=>({BET_ID,HOME_TEAM:"A",AWAY_TEAM:"B",RESULT:"Postponed"})));
  global.fetch = jest.fn(async (url, options) => {
    if (url.endsWith("/compare")) {
      requests.push(JSON.parse(options.body));
      return {ok:true,json:async()=>({updated:1,total:1})};
    }
    return {ok:true,json:async()=>[{bet_id:"675",pending:1},{bet_id:"674",pending:0}]};
  });
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option",{name:/674.*Completed/});
    fireEvent.click(screen.getByText(/Update Outstanding Betslips/));
    await screen.findByText(/Processed 1 of 1/);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({bet_id:"675",outstandingOnly:true,results:[{result:"Postponed"}]});
  } finally {
    sheet.mockRestore();
    confirm.mockRestore();
    global.fetch = originalFetch;
  }
});
