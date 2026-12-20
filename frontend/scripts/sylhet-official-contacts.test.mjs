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
const { contactsCheckedOn, sylhetUtilityContacts } = await import(
  `data:text/javascript;base64,${source}`
);

test("the published provider hotlines use official provenance", () => {
  const index = new Map(
    sylhetUtilityContacts.map((record) => [record.id, record]),
  );
  assert.equal(index.get("bpdb").phone, "16200");
  assert.equal(index.get("palli").phone, "16899");
  assert.equal(
    new URL(index.get("bpdb").source.url).hostname,
    "powerdivision.gov.bd",
  );
  assert.equal(index.get("bpdb").source.updatedOn, "2026-09-16");
});

test("older and undated contact information is not represented as newly published", () => {
  const index = new Map(
    sylhetUtilityContacts.map((record) => [record.id, record]),
  );
  assert.equal(index.get("ambarkhana").source.updatedOn, null);
  assert.equal(index.get("pbs1-hq").source.updatedOn, "2025-09-01");
  assert.equal(index.get("pbs2-hq").source.updatedOn, "2022-08-13");
  for (const record of sylhetUtilityContacts) {
    assert.match(record.phone, /^(?:[0-9]{5}|01[0-9]{9})$/);
    assert.match(record.source.url, /^https:\/\/[^/]+\.gov\.bd(?:\/|$)/);
    assert.ok(
      record.source.updatedOn === null ||
        record.source.updatedOn <= contactsCheckedOn,
    );
    assert.ok(!("areaIds" in record));
  }
});
