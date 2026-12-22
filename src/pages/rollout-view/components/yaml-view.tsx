import { CodeView } from '@cloudscape-design/code-view';
import yamlHighlight from '@cloudscape-design/code-view/highlight/yaml';
import { CopyToClipboard } from '@cloudscape-design/components';

/** Read only: a rollout from git is changed in git. */
export default function YamlView({ yaml }: { yaml: string }) {
  return (
    <CodeView
      content={yaml}
      lineNumbers
      highlight={yamlHighlight}
      ariaLabel="YAML of the rollout"
      actions={
        <CopyToClipboard
          variant="icon"
          textToCopy={yaml}
          copyButtonAriaLabel="Copy YAML"
          copySuccessText="Copied"
          copyErrorText="Could not copy"
        />
      }
    />
  );
}
