/** Text for users holds no words of the workshop: file names, milestones, “thing(s)” (directive of 2027-01-01, section 77). */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const BAD = /\bmilestone \d|packages\/|apps\/web|\.tsx?\b|takeoff2|\bdirective\b|\bTODO\b|\bFIXME\b|ESTIMATING §|(^| )[a-z-]{3,}\((s|es)\)/i;
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));

it('no developer terms and no “thing(s)” in the texts of the program', () => {
  const found: string[] = [];
  for (const root of ['engine/src', 'reports/src', 'model/src/v4', 'render2d/src', 'geometry/src', 'catalog/src', '../apps/web/src'])
    for (const f of files(join(import.meta.dirname, '../..', root))) {
      const s = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (n: ts.Node): void => {
        if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isLiteralTypeNode(n) || ts.isImportTypeNode(n)) return;
        // what stops a wrong formula is read by who wrote it
        if (ts.isNewExpression(n) && /Error$/.test(n.expression.getText())) return;
        const t = ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n) ? n.text : '';
        if (/ /.test(t) && BAD.test(t)) found.push(`${f.split('/').slice(-3).join('/')}:${s.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${t.trim().slice(0, 120)}`);
        ts.forEachChild(n, visit);
      };
      visit(s);
    }
  expect(found).toEqual([]);
});
