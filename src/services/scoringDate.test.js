import { scoringDate } from "./overUnderService";

test.each([
 ["2026-12-07","2026-12-07"],
 ["2026/12/7","2026-12-07"],
 ["2026-12-07T10:30:00Z","2026-12-07"],
 ["2024-02-29","2024-02-29"],
 ["2026-02-29",null],
 ["2026-04-31",null],
 ["07/12/2026",null],
 ["7-Dec",null],
 ["",null],
 [null,null]
])("scoring date %s normalizes to %s",(input,expected)=>{
 expect(scoringDate(input)).toBe(expected);
});
