import { useDocumentTitle } from '@/hooks/use-document-title';
import type { RolloutSource } from '@/pages/rollout-list/api/rollouts';
import RolloutOverview from '@/pages/rollout-view/components/rollout-overview';
import YamlView from '@/pages/rollout-view/components/yaml-view';
import { usePreview } from '@/pages/rollout-view/use-preview';
import {
  Alert,
  Button,
  Container,
  FormField,
  Header,
  SpaceBetween,
  Tabs,
  Textarea,
} from '@cloudscape-design/components';
import routing from '@routing';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isTooLarge, yamlFromFragment } from './one-off-link';

/** Kept in the history entry: survives a reload, and is not in the address. */
export type OneOffState = { yaml?: string };

function PasteForm({ initial, onPreview }: { initial: string; onPreview: (yaml: string) => void }) {
  const [yaml, setYaml] = useState(initial);
  const tooLarge = isTooLarge(yaml);
  return (
    <SpaceBetween size="l">
      <Container>
        <FormField
          label="YAML"
          description="The same format as files in rollouts/ of the config repo."
          errorText={tooLarge ? 'The YAML is larger than 32 KiB' : undefined}
          stretch
        >
          <Textarea
            value={yaml}
            onChange={({ detail }) => setYaml(detail.value)}
            rows={20}
            spellcheck={false}
            autoFocus
          />
        </FormField>
      </Container>
      <Button
        variant="primary"
        disabled={!yaml.trim() || tooLarge}
        onClick={() => onPreview(yaml)}
      >
        Preview
      </Button>
    </SpaceBetween>
  );
}

function OneOffPreview({ yaml, onEdit }: { yaml: string; onEdit: () => void }) {
  const source = useMemo<RolloutSource>(() => ({ yaml }), [yaml]);
  const { preview, receivedAt, error, isLoading, check } = usePreview(source);
  useDocumentTitle(preview?.title ? `One-off: ${preview.title}` : 'One-off rollout');

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={preview?.title ? 'One-off rollout' : undefined}
        actions={<Button onClick={onEdit}>Edit YAML</Button>}
      >
        {preview?.title ?? 'One-off rollout'}
      </Header>
      <Alert type="info">
        This YAML is not from git: it was pasted or came with a link. Read what it does before you run it.
      </Alert>
      <Tabs
        tabs={[
          {
            id: 'overview',
            label: 'Overview',
            content: (
              <RolloutOverview
                preview={preview}
                receivedAt={receivedAt}
                isLoading={isLoading}
                error={error}
                onCheck={check}
              />
            ),
          },
          { id: 'yaml', label: 'YAML', content: <YamlView yaml={yaml} /> },
        ]}
      />
    </SpaceBetween>
  );
}

/**
 * A YAML that is pasted, or comes in the fragment of a link. The fragment is moved out of the
 * address at once; a link never starts anything.
 */
export default function RolloutOneOff() {
  const location = useLocation();
  const navigate = useNavigate();
  const [linkError, setLinkError] = useState<string>();
  const [isEditing, setEditing] = useState(false);
  const yaml = (location.state as OneOffState | null)?.yaml;
  useDocumentTitle(yaml ? undefined : 'One-off rollout');

  function open(next: OneOffState) {
    navigate(routing.rolloutOneOff, { replace: true, state: next });
  }

  useEffect(() => {
    if (!location.hash) {
      return;
    }
    let fromLink: string | undefined;
    try {
      fromLink = yamlFromFragment(location.hash);
      setLinkError(undefined);
    } catch (error) {
      setLinkError((error as Error).message);
    }
    setEditing(false);
    open({ yaml: fromLink });
  }, [location.hash]);

  if (location.hash) {
    return null;
  }
  if (yaml && !isEditing) {
    return (
      <OneOffPreview
        yaml={yaml}
        onEdit={() => setEditing(true)}
      />
    );
  }
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Paste a YAML to see what it will change. Nothing runs before you press Run on the next screen."
      >
        One-off rollout
      </Header>
      {linkError && <Alert type="error">{linkError}</Alert>}
      <PasteForm
        initial={yaml ?? ''}
        onPreview={(next) => {
          setEditing(false);
          setLinkError(undefined);
          open({ yaml: next });
        }}
      />
    </SpaceBetween>
  );
}
