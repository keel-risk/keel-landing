import { useState } from 'react'
import { DashboardShell, Notice, Section } from './Shell'

/** The public API. The MCP server reads it; nothing is signed and no key is needed. */
const PUBLIC_API = 'https://api.keels.app/v1'
/** Pinned on purpose: a new release should not change what an agent sees without a choice. */
const PACKAGE = '@keel-official/mcp@0.3.0'

const CLAUDE_CODE_CMD = `claude mcp add keel --env KEEL_API_URL=${PUBLIC_API} -- npx -y ${PACKAGE}`

const CLIENT_JSON = `{
  "mcpServers": {
    "keel": {
      "command": "npx",
      "args": ["-y", "${PACKAGE}"],
      "env": {
        "KEEL_API_URL": "${PUBLIC_API}"
      }
    }
  }
}`

const HEALTH_CHECK = `curl ${PUBLIC_API}/health`
const HEALTH_CHECK_PS = `Invoke-RestMethod ${PUBLIC_API}/health`

// Names from the keel-mcp 0.3.0 tool list. The last three were added for SOW 2 Deliverable 3.
const TOOLS: { name: string; isNew?: boolean }[] = [
  { name: 'keel_status' },
  { name: 'get_methodology' },
  { name: 'list_assets' },
  { name: 'find_asset' },
  { name: 'get_asset_risk' },
  { name: 'get_risk_history' },
  { name: 'estimate_trade_depth' },
  { name: 'check_collateral_size' },
  { name: 'compare_assets' },
  { name: 'audit_blend_pool' },
  { name: 'get_exposures', isNew: true },
  { name: 'get_collapse_events', isNew: true },
  { name: 'get_band_transitions', isNew: true },
]

export function McpPage() {
  return (
    <DashboardShell>
      <Section className="pt-16">
        <h1 className="display max-w-[18ch] text-[clamp(34px,4.6vw,56px)]">Connect an AI agent to Keel.</h1>
        <p className="lede">
          Keel ships an MCP server, <code className="font-mono text-[15px]">{PACKAGE}</code>. It lets an agent such as Claude
          read the same figures this dashboard shows: the asset bands, depth, Blend exposure, collapse timelines and band
          transitions. It reads only. It never signs or sends a transaction.
        </p>
      </Section>

      <Section>
        <h2 className="text-xl font-medium">Before you start</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-soft">
          <li>Node.js with <code className="font-mono text-[13px]">npx</code> installed (any current LTS version).</li>
          <li>An MCP host: Claude Code, Claude Desktop, or any client that starts MCP servers over stdio.</li>
          <li>No account, API key or wallet. The API is public and read only.</li>
        </ul>
      </Section>

      <Section>
        <h2 className="text-xl font-medium">1. Check the API is up</h2>
        <p className="mt-3 text-soft">
          Run this first. If it fails, the MCP server will fail too, and the problem is the network or the API, not your setup.
          A healthy answer has <code className="font-mono text-[13px]">"status": "ok"</code> or <code className="font-mono text-[13px]">"degraded"</code>.
        </p>
        <CodeBlock label="macOS, Linux, or Git Bash" code={HEALTH_CHECK} />
        <CodeBlock label="Windows PowerShell" code={HEALTH_CHECK_PS} />
      </Section>

      <Section>
        <h2 className="text-xl font-medium">2. Connect it to your host</h2>

        <h3 className="mt-6 font-medium">Option A: Claude Code</h3>
        <p className="mt-2 text-soft">Run this once in a terminal. It saves the server to your user config.</p>
        <CodeBlock code={CLAUDE_CODE_CMD} />
        <p className="mt-3 text-soft">
          Start Claude Code and type <code className="font-mono text-[13px]">/mcp</code>. <code className="font-mono text-[13px]">keel</code> should
          be listed as connected with 13 tools.
        </p>

        <h3 className="mt-8 font-medium">Option B: Claude Desktop</h3>
        <p className="mt-2 text-soft">
          Open the config file. On Windows it is <code className="font-mono text-[13px]">%APPDATA%\Claude\claude_desktop_config.json</code>;
          on macOS it is <code className="font-mono text-[13px]">~/Library/Application Support/Claude/claude_desktop_config.json</code>.
          Add the <code className="font-mono text-[13px]">keel</code> entry below. If the file already has <code className="font-mono text-[13px]">mcpServers</code>,
          add only the <code className="font-mono text-[13px]">keel</code> entry inside it.
        </p>
        <CodeBlock code={CLIENT_JSON} />
        <p className="mt-3 text-soft">
          Fully quit Claude Desktop (tray or menu bar too), then open it again. Keel's tools should then be available in a new chat.
        </p>

        <h3 className="mt-8 font-medium">Option C: any other MCP client</h3>
        <p className="mt-2 text-soft">
          Use the same JSON as Option B. The client must start the command as a child process and talk to it over stdio.
        </p>
      </Section>

      <Section>
        <h2 className="text-xl font-medium">3. Ask a question to confirm it works</h2>
        <p className="mt-3 text-soft">Try one of these. The agent should call a Keel tool and quote the figures it gets back.</p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-soft">
          <li>“What is the current band of USTRY?” (calls <code className="font-mono text-[13px]">get_asset_risk</code>)</li>
          <li>“Which Blend reserves hold more than Keel's max safe collateral?” (calls <code className="font-mono text-[13px]">get_exposures</code>)</li>
          <li>“List the band transitions for USTRY.” (calls <code className="font-mono text-[13px]">get_band_transitions</code>)</li>
        </ul>
        <p className="mt-4 text-soft">
          The figures should match the same asset on the <a href="/assets" className="text-ink underline decoration-white/30 underline-offset-4 hover:decoration-white">Assets</a> page,
          with the same ledger number and methodology version.
        </p>
      </Section>

      <Section>
        <h2 className="text-xl font-medium">Tools</h2>
        <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-raised">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-[13px] text-faint">
                <th className="px-4 py-3 font-normal">Tool</th>
                <th className="px-4 py-3 font-normal">Added in</th>
              </tr>
            </thead>
            <tbody>
              {TOOLS.map((t) => (
                <tr key={t.name} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-[13px]">{t.name}</td>
                  <td className="px-4 py-3 text-soft">{t.isNew ? 'SOW 2, Deliverable 3' : 'earlier release'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-soft">
          Every value is passed through as the API sent it: decimal strings, <code className="font-mono text-[13px]">null</code> for
          “not measurable”, and the ledger sequence and methodology version on each answer.
        </p>
      </Section>

      <Section>
        <h2 className="text-xl font-medium">Troubleshooting</h2>
        <div className="mt-6 space-y-4">
          <Notice title="keel-mcp: command not found">
            You ran the command inside a checkout of the keel-mcp repository. <code className="font-mono text-[13px]">npx</code> then picks up
            the local copy, which has no binary by that name. Run it from any other folder.
          </Notice>
          <Notice title="The tools do not appear">
            Check that <code className="font-mono text-[13px]">npx -y {PACKAGE}</code> runs in a terminal without an error, then check
            the JSON is valid. Restart the host after any config change.
          </Notice>
          <Notice title="Tool errors with an error code">
            Errors come from the API as <code className="font-mono text-[13px]">error.code</code>. <code className="font-mono text-[13px]">RATE_LIMITED</code> means
            wait and retry. <code className="font-mono text-[13px]">ASSET_NOT_MONITORED</code> means Keel does not watch that asset. <code className="font-mono text-[13px]">HISTORICAL_UNAVAILABLE</code> means
            the history is not stored for that source.
          </Notice>
          <Notice title="I want to test against a local backend">
            Set <code className="font-mono text-[13px]">KEEL_API_URL</code> to <code className="font-mono text-[13px]">http://localhost:8000/v1</code> in the
            same <code className="font-mono text-[13px]">env</code> block. Your local API must be running.
          </Notice>
        </div>
      </Section>
    </DashboardShell>
  )
}

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard can be blocked. The text is still visible and can be selected by hand.
    }
  }
  return (
    <div className="mt-3">
      {label && <div className="mb-1.5 text-[13px] text-faint">{label}</div>}
      <div className="relative rounded-lg border border-line bg-sunk">
        <pre className="overflow-x-auto p-4 pr-24 font-mono text-[13px] leading-relaxed text-soft">
          <code>{code}</code>
        </pre>
        <button
          type="button"
          onClick={copy}
          className="absolute right-2 top-2 rounded-md border border-line-strong px-2.5 py-1 text-xs text-soft hover:text-ink"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}
