import { scoringDate } from "./overUnderService";

test.each([
 ["2026-12-07","2026-12-07"],
 ["2026/12/7","2026-12-07"],
 ["2026-12-07T10:30:00Z","2026-12-07"],
 ["2024-02-29","2024-02-29"],
 ["2026-02-29",null],
 ["2026-04-31",null],
 ["07/12/2026",null],
 ["7-Dec","2025-12-07"],
 ["29-Feb",null],
 ["",null],
 [null,null]
])("scoring date %s normalizes to %s",(input,expected)=>{
 expect(scoringDate(input)).toBe(expected);
});

 test.each([
 ["13-Dec","2026/12/07 - 638","2026-12-13"],
 ["02-Jan","2026/12/30 - 001","2027-01-02"],
 ["31-Dec","2027/01/01 - 002","2026-12-31"],
 ["31-Feb","2026/02/20 - 003",null],
 ["13-Dec","invalid",null],
 ["13-Dec","2026/02/30 - 100",null],
 ["13-Dec","  ","2025-12-13"],
 ["2025-12-13","2026/12/07 - 638","2025-12-13"]
 ])("resolves %s with booking ID %s",(value,id,expected)=>expect(scoringDate(value,id)).toBe(expected));
