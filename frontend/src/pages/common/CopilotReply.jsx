function tableCells(line) {
  return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function cleanFormatting(text) {
  return text.replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/(?<![\w*_])(\*{1,3}|_{1,3}|~~)(?=\S)(.+?)(?<=\S)\1(?![\w*_])/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1");
}

export default function CopilotReply({ text }) {
  const lines = text.split(/\r?\n/);
  const blocks = [];
  let prose = [];

  function flushProse() {
    const paragraph = prose.join("\n").trim();
    if (paragraph) blocks.push(<p key={blocks.length}>{cleanFormatting(paragraph)}</p>);
    prose = [];
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const headers = tableCells(line);
    const divider = tableCells(lines[index + 1] || "");
    if (line.includes("|") && headers.length > 1 && divider.length === headers.length &&
        divider.every((cell) => /^:?-{3,}:?$/.test(cell))) {
      flushProse();
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].includes("|")) {
        const cells = tableCells(lines[index]);
        if (cells.length !== headers.length) break;
        rows.push(cells);
        index += 1;
      }
      index -= 1;
      blocks.push(
        <div className="copilot-table-scroll" key={blocks.length} role="region" aria-label="Copilot results" tabIndex={0}>
          <table className="copilot-table">
            <thead><tr>{headers.map((header, column) => <th key={column} scope="col">{cleanFormatting(header)}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>{row.map((cell, column) => <td key={column}>{cleanFormatting(cell)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    } else if (line.trim()) {
      prose.push(line);
    } else {
      flushProse();
    }
  }

  flushProse();
  return <div className="copilot-reply">{blocks}</div>;
}
