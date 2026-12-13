import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import type { WorkspaceProject } from '../schemas/project.schema.js';

/**
 * Splits any raw string containing newlines into clean separate Paragraphs so Word formatting never breaks
 * (docx TextRuns must not contain literal '\n' characters).
 */
function makePlainParagraphs(
  text: string,
  options?: { italics?: boolean; bold?: boolean; bullet?: boolean; color?: string }
): Paragraph[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return [
      new Paragraph({
        children: [new TextRun({ text: '—', italics: options?.italics, color: options?.color })]
      })
    ];
  }
  return lines.map(
    (line) =>
      new Paragraph({
        bullet: options?.bullet ? { level: 0 } : undefined,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: line,
            italics: options?.italics,
            bold: options?.bold,
            color: options?.color
          })
        ]
      })
  );
}

function makeTableCell(text: string, header = false, color?: string): TableCell {
  return new TableCell({
    shading: header ? { fill: 'ECEAE2' } : undefined,
    children: makePlainParagraphs(text, { bold: header, color })
  });
}

/**
 * Compiles a project's live brief_data (or locked_snapshot when locked) into a real binary .docx document.
 */
export async function buildProjectBriefDocxBuffer(project: WorkspaceProject): Promise<Buffer> {
  const brief = project.status === 'locked' && project.lockedSnapshot
    ? project.lockedSnapshot
    : project.briefData;

  const readinessPct = brief.readinessBreakdown?.finalScore ?? 0;
  const formatted = brief.formattedDocument ?? null;
  const confirmedItems = brief.items.filter((i) => i.tier === 'CONFIRMED');
  const technicalItems = brief.items.filter((i) => i.category === 'TECHNICAL');
  const openItems = brief.items.filter((i) => i.tier !== 'CONFIRMED');
  const openCollisions = (brief.collisions ?? []).filter((c) => c.status === 'open');
  const exclusions = brief.explicitExclusions ?? [];
  const acceptance = brief.acceptanceCriteria ?? [];

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
      children: [new TextRun({ text: project.title, bold: true })]
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `BriefReady Scope Baseline  |  Version: v${project.version}  |  Status: ${project.status.toUpperCase()}  |  Readiness: ${readinessPct}%  |  Updated: ${new Date(
            project.updatedAt
          ).toLocaleDateString()}`,
          color: '4A5557',
          size: 20
        })
      ]
    })
  ];

  if (formatted) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 120 },
        children: [new TextRun({ text: '1. Executive Summary', bold: true })]
      }),
      ...makePlainParagraphs(formatted.executiveSummary)
    );

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: '2. Confirmed Scope', bold: true })]
      })
    );
    if (formatted.confirmedScopeGroups.length > 0) {
      for (const grp of formatted.confirmedScopeGroups) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 140, after: 80 },
            children: [new TextRun({ text: grp.groupTitle, bold: true })]
          })
        );
        for (const it of grp.items.filter(
          (entry) => entry.detail.trim() && entry.detail.trim().toLowerCase() !== 'to be confirmed'
        )) {
          const showDetail = it.detail.trim().toLowerCase() !== it.label.trim().toLowerCase();
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 80 },
              children: [
                new TextRun({ text: showDetail ? `${it.label}: ` : it.label, bold: true }),
                ...(showDetail ? [new TextRun({ text: it.detail })] : []),
                ...(it.isClientDelegated
                  ? [new TextRun({ text: '  (Client delegated)', bold: true, color: '047857' })]
                  : [])
              ]
            })
          );
        }
      }
    } else {
      children.push(...makePlainParagraphs('No confirmed scope items recorded yet.', { italics: true }));
    }

    if (formatted.technicalRequirements.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
          children: [new TextRun({ text: 'Technical Requirements', bold: true })]
        })
      );
      for (const tech of formatted.technicalRequirements) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 80 },
            children: [
              new TextRun({ text: `${tech.label}: `, bold: true }),
              new TextRun({ text: tech.detail }),
              ...(tech.isClientDelegated
                ? [new TextRun({ text: '  (Client delegated)', bold: true, color: '047857' })]
                : [])
            ]
          })
        );
      }
    }

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: '3. Deliverables & Timeline', bold: true })]
      })
    );
    if (formatted.deliverablesAndTimeline.length > 0) {
      for (const del of formatted.deliverablesAndTimeline) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 80 },
            children: [
              new TextRun({ text: `${del.label}: `, bold: true }),
              new TextRun({ text: del.detail }),
              ...(del.isClientDelegated
                ? [new TextRun({ text: '  (Client delegated)', bold: true, color: '047857' })]
                : [])
            ]
          })
        );
      }
    } else {
      children.push(...makePlainParagraphs('Pending deliverable & timeline confirmation.', { italics: true }));
    }

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: '4. Explicit Exclusions', bold: true })]
      })
    );
    if (formatted.explicitExclusions.length > 0) {
      for (const exc of formatted.explicitExclusions) {
        children.push(...makePlainParagraphs(exc, { bullet: true }));
      }
    } else {
      children.push(...makePlainParagraphs('None explicitly locked yet.', { italics: true }));
    }

    if (formatted.remainingOpenDecisions.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
          children: [new TextRun({ text: '5. Remaining Open Decisions', bold: true })]
        })
      );
      for (const op of formatted.remainingOpenDecisions) {
        children.push(...makePlainParagraphs(`${op.label}: ${op.detail}`, { bullet: true }));
      }
    }

    if (formatted.clientSignOff) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
          children: [new TextRun({ text: '6. Client Sign-Off', bold: true })]
        }),
        ...makePlainParagraphs(
          `Confirmed by: ${formatted.clientSignOff.signerName ?? 'Client'}${
            formatted.clientSignOff.signerRole ? ` (${formatted.clientSignOff.signerRole})` : ''
          }${formatted.clientSignOff.submittedAt ? ` on ${new Date(formatted.clientSignOff.submittedAt).toLocaleString()}` : ''}`
        ),
        ...(formatted.clientSignOff.summaryNote
          ? makePlainParagraphs(formatted.clientSignOff.summaryNote, { italics: true })
          : [])
      );
    }

    const doc = new Document({
      sections: [{ children }]
    });
    return Packer.toBuffer(doc);
  }

  // Section 1: Confirmed Scope
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 120 },
      children: [new TextRun({ text: '1. Confirmed Scope & Verbatim Citations', bold: true })]
    })
  );

  if (confirmedItems.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: 'D1CEC4' },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: 'D1CEC4' },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E5E2D9' }
        },
        rows: [
          new TableRow({
            children: [
              makeTableCell('Category', true),
              makeTableCell('Requirement', true),
              makeTableCell('Agreed Detail', true),
              makeTableCell('Verbatim Client Quote / Source', true)
            ]
          }),
          ...confirmedItems.map(
            (item) =>
              new TableRow({
                children: [
                  makeTableCell(item.category),
                  makeTableCell(item.label),
                  makeTableCell(item.value),
                  makeTableCell(
                    item.confirmationState === 'CLIENT_DELEGATED'
                      ? `[Client Delegated via ${item.provenance?.source ?? 'Clarity Link'}]`
                      : item.verbatimQuote
                        ? `"${item.verbatimQuote}" [${item.provenance?.source ?? 'Original Request'}]`
                        : `[${item.provenance?.source ?? 'Manual Edit'}]`,
                    false,
                    item.confirmationState === 'CLIENT_DELEGATED' ? '047857' : undefined
                  )
                ]
              })
          )
        ]
      })
    );
  } else {
    children.push(...makePlainParagraphs('No confirmed items recorded yet.', { italics: true }));
  }

  if (technicalItems.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: 'Technical Requirements', bold: true })]
      })
    );
    for (const tech of technicalItems) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: [
            new TextRun({ text: `${tech.label}: `, bold: true }),
            new TextRun({ text: tech.value }),
            ...(tech.confirmationState === 'CLIENT_DELEGATED'
              ? [new TextRun({ text: '  (Client delegated)', bold: true, color: '047857' })]
              : [])
          ]
        })
      );
    }
  }

  // Section 2: Deliverables & Definition of Done
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 260, after: 120 },
      children: [new TextRun({ text: '2. Deliverables & Definition of Done (Pass / Fail)', bold: true })]
    })
  );

  if (acceptance.length > 0) {
    const itemById = new Map(brief.items.map((i) => [i.id, i]));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeTableCell('Deliverable', true),
              makeTableCell('Observable Property', true),
              makeTableCell('Pass / Fail Threshold', true),
              makeTableCell('Approver & Reference', true)
            ]
          }),
          ...acceptance.map((c) => {
            const del = itemById.get(c.deliverableId);
            return new TableRow({
              children: [
                makeTableCell(del?.label ?? c.deliverableId),
                makeTableCell(c.observableProperty),
                makeTableCell(c.threshold),
                makeTableCell(`${c.approver} (${c.reference})`)
              ]
            });
          })
        ]
      })
    );
  } else {
    children.push(
      ...makePlainParagraphs('Pass/Fail Done criteria pending freelancer & client confirmation.', {
        italics: true
      })
    );
  }

  // Section 3: Explicit Exclusions
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 260, after: 120 },
      children: [new TextRun({ text: '3. Explicitly Out of Scope (Guardrails)', bold: true })]
    })
  );
  if (exclusions.length > 0) {
    for (const exc of exclusions) {
      children.push(
        ...makePlainParagraphs(`${exc.text} [${exc.origin}]`, { bullet: true })
      );
    }
  } else {
    children.push(...makePlainParagraphs('None explicitly locked yet.', { italics: true }));
  }

  // Section 4: Open Decisions & Collisions
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 260, after: 120 },
      children: [new TextRun({ text: '4. Open Decisions & Scope Collisions (To Be Confirmed)', bold: true })]
    })
  );
  if (openCollisions.length > 0) {
    for (const col of openCollisions) {
      children.push(
        ...makePlainParagraphs(`[${col.severity}] ${col.title}: ${col.description}`, { bullet: true })
      );
    }
  }
  if (openItems.length > 0) {
    for (const it of openItems) {
      children.push(
        ...makePlainParagraphs(`[${it.tier}] ${it.label}: ${it.value}`, { bullet: true })
      );
    }
  }
  if (openCollisions.length === 0 && openItems.length === 0) {
    children.push(...makePlainParagraphs('All open items and collisions have been resolved.', { italics: true }));
  }

  // Section 5: Client Sign-Off Receipt & Provenance Trail
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 260, after: 120 },
      children: [new TextRun({ text: '5. Client Sign-Off Receipt & Audit Provenance', bold: true })]
    })
  );
  if (project.clarityReceipt.length > 0) {
    for (const entry of project.clarityReceipt) {
      children.push(
        ...makePlainParagraphs(
          `${entry.question} -> "${entry.englishGloss ?? entry.answer}" (Confirmed ${new Date(
            entry.answeredAt
          ).toLocaleDateString()})`,
          { bullet: true }
        )
      );
    }
  }
  for (const prov of project.provenanceLogs.slice(-15)) {
    children.push(
      ...makePlainParagraphs(
        `[${prov.sourceTag}] ${prov.itemId}: ${prov.newValue} (${new Date(prov.createdAt).toLocaleString()})`,
        { bullet: true }
      )
    );
  }

  const changeOrders = brief.changeOrders ?? [];
  if (changeOrders.length > 0) {
    children.push(
      new Paragraph({
        text: '6. Approved Change-Order Addendum',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 120 }
      })
    );
    const coRows = [
      new TableRow({
        children: [
          makeTableCell('CO ID', true),
          makeTableCell('Title & Scope', true),
          makeTableCell('Cost / Timeline Impact', true),
          makeTableCell('Client Sign-Off', true)
        ]
      }),
      ...changeOrders.map(
        (co) =>
          new TableRow({
            children: [
              makeTableCell(`${co.id} (${co.decision.toUpperCase()})`),
              makeTableCell(`${co.title}\n${co.scopeItems.map((s) => `• ${s}`).join('\n')}`),
              makeTableCell(`Cost: ${co.costDelta}\nTimeline: ${co.timelineDelta}`),
              makeTableCell(
                `${co.signerName}${co.signerRole ? ` (${co.signerRole})` : ''}\n${new Date(co.signedAt).toLocaleDateString()}`
              )
            ]
          })
      )
    ];
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: coRows
      })
    );
  }

  const doc = new Document({
    sections: [{ children }]
  });

  return Packer.toBuffer(doc);
}
