import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const path = new URL("../src/sylhet-official-contacts.ts", import.meta.url);
const input = readFileSync(path, "utf8");
const { outputText } = ts.transpileModule(input, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
});
const source = Buffer.from(outputText).toString("base64");
const {
  contactsCheckedOn,
  searchUtilityContacts,
  sylhetUtilityContacts,
  toTelHref,
  utilityBoundaryNote,
} = await import(`data:text/javascript;base64,${source}`);

test("the published provider hotlines preserve existing IDs and official provenance", () => {
  const index = new Map(
    sylhetUtilityContacts.map((record) => [record.id, record]),
  );
  assert.equal(index.get("power-division").phone, "16999");
  assert.equal(index.get("bpdb").phone, "16200");
  assert.equal(index.get("palli").phone, "16899");
  assert.deepEqual(index.get("pgcb").phones, ["02-226600969"]);
  assert.deepEqual(index.get("ambarkhana").phones, [
    "02997700427",
    "01786-958120",
  ]);
  assert.equal(
    new URL(index.get("bpdb").source.url).hostname,
    "powerdivision.gov.bd",
  );
  assert.equal(index.get("bpdb").source.updatedOn, "2026-09-16");
  assert.ok(utilityBoundaryNote[0].includes("বিদ্যুৎ বিলে"));
});

test("older and undated contact information is not represented as newly published and tel links are valid", () => {
  const index = new Map(
    sylhetUtilityContacts.map((record) => [record.id, record]),
  );
  assert.equal(index.get("ambarkhana").source.updatedOn, null);
  assert.equal(index.get("pbs1-hq").source.updatedOn, "2025-09-01");
  assert.equal(index.get("pbs2-hq").source.updatedOn, "2022-08-13");
  for (const record of sylhetUtilityContacts) {
    assert.match(record.phone, /^(?:[0-9]{5}|0[0-9]{9,10})$/);
    for (const num of record.phones) {
      assert.match(toTelHref(num), /^tel:(?:[0-9]{5}|0[0-9]{9,10})$/);
    }
    assert.match(record.source.url, /^https:\/\/[^/]+\.gov\.bd(?:\/|$)/);
    assert.ok(
      record.source.updatedOn === null ||
        record.source.updatedOn <= contactsCheckedOn,
    );
    assert.ok(!("areaIds" in record));
  }
});

test("bilingual search resolves গোলাপগঞ্জ / Golapganj to Sylhet PBS-1 (01769-401870) and আম্বরখানা to BPDB Sylhet S&D-1", () => {
  for (const query of ["গোলাপগঞ্জ", "Golapganj", "golapganj"]) {
    const results = searchUtilityContacts(query);
    assert.ok(results.length >= 1, `Expected match for ${query}`);
    assert.equal(results[0].id, "pbs1-golapganj");
    assert.equal(results[0].provider[1], "Sylhet PBS-1");
    assert.deepEqual(results[0].phones, ["01769-401870"]);
    assert.equal(toTelHref(results[0].phones[0]), "tel:01769401870");
  }

  for (const query of ["আম্বরখানা", "Ambarkhana"]) {
    const results = searchUtilityContacts(query);
    assert.ok(results.length >= 1, `Expected match for ${query}`);
    assert.equal(results[0].provider[1], "BPDB Sylhet S&D-1");
    assert.ok(
      results.some((r) => r.phones.includes("01786-958120")) &&
        results.some((r) => r.phones.includes("01755-582335")),
    );
  }
});
