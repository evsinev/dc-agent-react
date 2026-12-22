import styled from '@emotion/styled';

const Lines = styled.pre`
  margin: 0;
  padding: 8px 0;
  overflow-x: auto;
  font-family: Monaco, Menlo, Consolas, 'Courier Prime', Courier, monospace;
  font-size: 12px;
  line-height: 18px;
`;

const Line = styled.span<{ kind: 'added' | 'removed' | 'place' | 'other' }>`
  display: block;
  min-width: max-content;
  padding: 0 12px;
  white-space: pre;
  background: ${({ kind }) =>
    kind === 'added' ? 'rgba(41, 173, 50, 0.16)' : kind === 'removed' ? 'rgba(235, 111, 111, 0.18)' : 'transparent'};
  opacity: ${({ kind }) => (kind === 'place' ? 0.6 : 1)};
`;

function kindOf(line: string): 'added' | 'removed' | 'place' | 'other' {
  if (line.startsWith('+')) {
    return 'added';
  }
  if (line.startsWith('-')) {
    return 'removed';
  }
  return line.startsWith('@@') ? 'place' : 'other';
}

/** A unified diff exactly as the agent printed it: spaces matter in configs. */
export default function DiffLines({ lines }: { lines: string[] }) {
  return (
    <Lines>
      {lines.map((line, index) => (
        <Line
          key={index}
          kind={kindOf(line)}
        >
          {line || ' '}
        </Line>
      ))}
    </Lines>
  );
}
