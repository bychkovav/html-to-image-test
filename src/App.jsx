import { useRef, useState, useCallback } from 'react'
import { toJpeg } from 'html-to-image'
import { convertHtmlToMarkdown } from 'dom-to-semantic-markdown'
import './App.css'

// --- fake data ---
const STATUSES = ['Active', 'Pending', 'Closed', 'Review', 'Blocked']
const TEAMS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Omega']
const STATUS_COLOR = {
  Active: '#22c55e',
  Pending: '#f59e0b',
  Closed: '#6b7280',
  Review: '#3b82f6',
  Blocked: '#ef4444',
}

function seededRand(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff
    return (s >>> 0) / 0xffffffff
  }
}

function generateRows(count) {
  const rand = seededRand(42)
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    project: `Project ${String.fromCharCode(65 + (i % 26))}-${1000 + i}`,
    owner: `User ${(i % 15) + 1}`,
    team: TEAMS[i % TEAMS.length],
    status: STATUSES[i % STATUSES.length],
    priority: Math.floor(rand() * 5) + 1,
    progress: Math.floor(rand() * 100),
    budget: Math.floor(rand() * 90000) + 10000,
    spent: Math.floor(rand() * 90000) + 10000,
    tasks: Math.floor(rand() * 40) + 5,
    bugs: Math.floor(rand() * 20),
    score: (rand() * 10).toFixed(1),
    updated: `2026-0${(i % 9) + 1}-${String(Math.floor(rand() * 28) + 1).padStart(2, '0')}`,
  }))
}

const ROWS = generateRows(120)

// --- screenshot helper ---
async function captureNode(node, setCapturing) {
  setCapturing(true)

  // Hide rows outside the visible scroll area of .table-wrapper to reduce
  // the number of DOM nodes html-to-image has to process (6–8× speedup).
  const hiddenRows = []
  const tableWrapper = node.querySelector('.table-wrapper')
  if (tableWrapper) {
    const scrollTop = tableWrapper.scrollTop
    const visibleBottom = scrollTop + tableWrapper.clientHeight
    const tbody = tableWrapper.querySelector('tbody')
    if (tbody) {
      Array.from(tbody.rows).forEach((row) => {
        const rowTop = row.offsetTop
        const rowBottom = rowTop + row.offsetHeight
        if (rowBottom < scrollTop || rowTop > visibleBottom) {
          row.style.display = 'none'
          hiddenRows.push(row)
        }
      })
    }
  }

  // For each sensitive element: hide it and insert a plain <div> mask in its place.
  // html-to-image clones the DOM and copies .value from inputs, so we cannot rely
  // on just setting el.value — a plain div with masked text is the only safe approach.
  const sensitiveEls = Array.from(node.querySelectorAll('[data-sensitive]'))
  const replacements = []

  sensitiveEls.forEach((el) => {
    const cs = window.getComputedStyle(el)
    const mask = document.createElement('div')
    mask.textContent = '••••••••'
    // Mirror the input's box so the layout doesn't shift
    mask.style.cssText = `
      width:${cs.width};
      min-height:${cs.height};
      padding:${cs.padding};
      border:${cs.border};
      border-radius:${cs.borderRadius};
      background:${cs.backgroundColor};
      font-size:${cs.fontSize};
      font-family:${cs.fontFamily};
      color:#94a3b8;
      display:flex;
      align-items:center;
      letter-spacing:3px;
      box-sizing:border-box;
    `
    el.parentNode.insertBefore(mask, el)
    el.style.display = 'none'
    replacements.push({ el, mask })
  })

  try {
    const dataUrl = await toJpeg(node, {
      quality: 0.65,
      pixelRatio: 1,
      skipFonts: true,
      width: node.clientWidth,
      height: node.clientHeight,
      filter: (el) =>
        !el.classList?.contains('capture-btn') &&
        !el.classList?.contains('preview-overlay'),
    })

    const base64 = dataUrl.split(',')[1]
    const sizeKb = Math.round((base64.length * 3) / 4 / 1024)
    console.log(`[Screenshot] size: ~${sizeKb} kb`)
    if (sizeKb > 200) {
      console.warn('[Screenshot] image exceeds 200 kb')
    }
    console.log('[Screenshot] base64:')
    console.log(base64)
    return base64
  } finally {
    // Always restore: remove mask divs and show original elements
    replacements.forEach(({ el, mask }) => {
      el.style.display = ''
      mask.remove()
    })
    // Restore hidden rows
    hiddenRows.forEach((row) => {
      row.style.display = ''
    })
    setCapturing(false)
  }
}

// --- sub-components ---
function ProgressBar({ value }) {
  const color = value > 70 ? '#22c55e' : value > 40 ? '#f59e0b' : '#ef4444'
  return (
    <div className="progress-track">
      <div className="progress-fill" style={{ width: `${value}%`, background: color }} />
    </div>
  )
}

function Sparkline({ seed }) {
  const rand = seededRand(seed)
  const pts = Array.from({ length: 8 }, () => Math.floor(rand() * 36) + 4)
  const max = Math.max(...pts)
  const W = 70, H = 26
  const coords = pts.map((v, i) => `${(i / (pts.length - 1)) * W},${H - (v / max) * H}`).join(' ')
  return (
    <svg width={W} height={H}>
      <polyline points={coords} fill="none" stroke="#6366f1" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

function SensitiveSection() {
  const [apiKey, setApiKey] = useState('sk-prod-abc123xyz789secret')
  const [password, setPassword] = useState('SuperSecret#99!')
  const [ssn, setSsn] = useState('123-45-6789')
  const [token, setToken] = useState('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEyMyJ9.abc')

  return (
    <section className="sensitive-section">
      <h3 className="section-title">
        <span className="lock-icon">&#128274;</span> Sensitive Credentials
        <span className="sensitive-note">masked on screenshot</span>
      </h3>
      <div className="sensitive-grid">
        <label>
          API Key
          <input data-sensitive type="text" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        </label>
        <label>
          Password
          <input data-sensitive type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label>
          SSN
          <input data-sensitive type="text" value={ssn} onChange={(e) => setSsn(e.target.value)} />
        </label>
        <label>
          Auth Token
          <textarea data-sensitive value={token} onChange={(e) => setToken(e.target.value)} rows={2} />
        </label>
      </div>
    </section>
  )
}

export default function App() {
  const contentRef = useRef(null)
  const [capturing, setCapturing] = useState(false)
  const [preview, setPreview] = useState(null)
  const [markdown, setMarkdown] = useState(null)

  const handleCapture = useCallback(async () => {
    if (!contentRef.current || capturing) return
    const b64 = await captureNode(contentRef.current, setCapturing)
    if (b64) setPreview('data:image/jpeg;base64,' + b64)
  }, [capturing])

  const handleMarkdown = useCallback(() => {
    if (!contentRef.current) return
    const md = convertHtmlToMarkdown(contentRef.current.outerHTML)
    setMarkdown(md)
  }, [])

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-logo">DashGrid</span>
        <span className="app-subtitle">Project Overview — Q2 2026</span>
      </header>

      {/* Only this node is captured */}
      <main className="app-main" ref={contentRef}>
        <SensitiveSection />

        <section className="grid-section">
          <h3 className="section-title">Project Portfolio <span className="row-count">({ROWS.length} items)</span></h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  {['#','Project','Owner','Team','Status','Priority','Progress','Budget ($)','Spent ($)','Tasks','Bugs','Score','Trend','Updated'].map(h => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.id} className={row.id % 2 === 0 ? 'row-even' : 'row-odd'}>
                    <td className="cell-muted">{row.id}</td>
                    <td className="cell-project">{row.project}</td>
                    <td>{row.owner}</td>
                    <td><span className="badge badge-team">{row.team}</span></td>
                    <td>
                      <span className="badge badge-status" style={{
                        background: STATUS_COLOR[row.status] + '22',
                        color: STATUS_COLOR[row.status],
                        borderColor: STATUS_COLOR[row.status] + '55',
                      }}>
                        {row.status}
                      </span>
                    </td>
                    <td>
                      <div className="priority-dots">
                        {Array.from({ length: 5 }, (_, i) => (
                          <span key={i} className={`dot ${i < row.priority ? 'dot-on' : 'dot-off'}`} />
                        ))}
                      </div>
                    </td>
                    <td>
                      <ProgressBar value={row.progress} />
                      <span className="cell-muted">{row.progress}%</span>
                    </td>
                    <td className="cell-num">{row.budget.toLocaleString()}</td>
                    <td className="cell-num">{row.spent.toLocaleString()}</td>
                    <td className="cell-num">{row.tasks}</td>
                    <td className={`cell-num ${row.bugs > 10 ? 'bugs-high' : ''}`}>{row.bugs}</td>
                    <td className="cell-num">{row.score}</td>
                    <td><Sparkline seed={row.id * 7} /></td>
                    <td className="cell-muted">{row.updated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <button
        className={`capture-btn ${capturing ? 'capture-btn--busy' : ''}`}
        onClick={handleCapture}
        disabled={capturing}
        title="Capture page screenshot — sensitive fields will be masked"
      >
        {capturing ? '⏳ Capturing…' : '📷 Screenshot'}
      </button>

      <button
        className="capture-btn markdown-btn"
        onClick={handleMarkdown}
        title="Convert visible content to semantic Markdown"
      >
        📄 To Markdown
      </button>

      {preview && (
        <div className="preview-overlay" onClick={() => setPreview(null)}>
          <div className="preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header">
              <span>Screenshot preview &mdash; base64 logged to console</span>
              <button className="preview-close" onClick={() => setPreview(null)}>✕</button>
            </div>
            <img src={preview} alt="screenshot" className="preview-img" />
          </div>
        </div>
      )}

      {markdown && (
        <div className="preview-overlay" onClick={() => setMarkdown(null)}>
          <div className="preview-modal markdown-modal" onClick={(e) => e.stopPropagation()}>
            <div className="preview-header">
              <span>Semantic Markdown output</span>
              <button className="preview-close" onClick={() => setMarkdown(null)}>✕</button>
            </div>
            <pre className="markdown-output">{markdown}</pre>
          </div>
        </div>
      )}
    </div>
  )
}
