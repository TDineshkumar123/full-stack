/* ═══════════════════════════════════════════════════════════════
   BFHL Explorer — Frontend Logic
   ═══════════════════════════════════════════════════════════════ */

const API_URL = window.location.origin + '/bfhl';

/* ── DOM refs ──────────────────────────────────────────────── */
const $input         = document.getElementById('data-input');
const $charCounter   = document.getElementById('char-counter');
const $btnExample    = document.getElementById('btn-example');
const $btnClear      = document.getElementById('btn-clear');
const $btnSubmit     = document.getElementById('btn-submit');
const $btnCopy       = document.getElementById('btn-copy');
const $loader        = document.getElementById('loader');
const $errorSection  = document.getElementById('error-section');
const $errorMessage  = document.getElementById('error-message');
const $results       = document.getElementById('results-section');
const $identAvatar   = document.getElementById('identity-avatar');
const $identInfo     = document.getElementById('identity-info');
const $statTrees     = document.getElementById('stat-trees-val');
const $statCycles    = document.getElementById('stat-cycles-val');
const $statLargest   = document.getElementById('stat-largest-val');
const $statInvalid   = document.getElementById('stat-invalid-val');
const $hierarchies   = document.getElementById('hierarchies-grid');
const $invalidList   = document.getElementById('invalid-list');
const $duplicateList = document.getElementById('duplicate-list');
const $invalidCount  = document.getElementById('invalid-count');
const $dupCount      = document.getElementById('duplicate-count');
const $rawJsonCode   = document.getElementById('raw-json-code');

/* ── Example data ──────────────────────────────────────────── */
const EXAMPLE_DATA =
`A->B, A->C, B->D, C->E, E->F
X->Y, Y->Z, Z->X
P->Q, Q->R
G->H, G->H, G->I
hello, 1->2, A->`;

/* ── Edge counter ──────────────────────────────────────────── */
function updateCounter() {
    const items = parseInput($input.value);
    const n = items.length;
    $charCounter.textContent = n === 0 ? '0 edges' : `${n} edge${n !== 1 ? 's' : ''}`;
}

function parseInput(raw) {
    // Split by comma or newline; keep empty strings (they are valid invalid entries)
    return raw
        .split(/[,\n]+/)
        .map(s => s.trim())
        .filter(s => s !== '');   // only strip truly empty splits (e.g. trailing comma)
}

$input.addEventListener('input', updateCounter);
updateCounter();

/* ── Events ────────────────────────────────────────────────── */
$btnExample.addEventListener('click', () => {
    $input.value = EXAMPLE_DATA;
    updateCounter();
    $input.focus();
});

$btnClear.addEventListener('click', () => {
    $input.value = '';
    updateCounter();
    hideResults();
    hideError();
    $input.focus();
});

$btnSubmit.addEventListener('click', handleSubmit);

$input.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleSubmit();
});

$btnCopy.addEventListener('click', e => {
    e.stopPropagation();
    navigator.clipboard.writeText($rawJsonCode.textContent).then(() => {
        const orig = $btnCopy.textContent;
        $btnCopy.textContent = '✓ Copied';
        setTimeout(() => { $btnCopy.textContent = orig; }, 2000);
    });
});

/* ── Submit ────────────────────────────────────────────────── */
async function handleSubmit() {
    const raw = $input.value.trim();
    if (!raw) {
        showError('Please enter at least one node edge (e.g. A->B).');
        return;
    }

    const dataArray = parseInput(raw);

    hideError();
    hideResults();
    showLoader();
    $btnSubmit.disabled = true;

    try {
        const res = await fetch(API_URL, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ data: dataArray }),
        });

        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.error || `Server error ${res.status}`);
        }

        const result = await res.json();
        renderResults(result);
    } catch (err) {
        showError(err.message || 'Failed to reach the API. Check your connection.');
    } finally {
        hideLoader();
        $btnSubmit.disabled = false;
    }
}

/* ── Render ────────────────────────────────────────────────── */
function renderResults(data) {
    // Identity
    const initial = (data.user_id || '?').charAt(0).toUpperCase();
    $identAvatar.textContent = initial;

    $identInfo.innerHTML = '';
    [
        ['User ID',      data.user_id],
        ['Email',        data.email_id],
        ['Roll Number',  data.college_roll_number],
    ].forEach(([label, value]) => {
        const div = el('div', 'info-item');
        div.appendChild(el('span', 'info-item__label', label));
        div.appendChild(el('span', 'info-item__value', value));
        $identInfo.appendChild(div);
    });

    // Stats
    $statTrees.textContent   = data.summary.total_trees;
    $statCycles.textContent  = data.summary.total_cycles;
    $statLargest.textContent = data.summary.largest_tree_root || '—';
    $statInvalid.textContent = data.invalid_entries.length;

    // Hierarchies
    $hierarchies.innerHTML = '';
    data.hierarchies.forEach((h, i) => {
        const card = el('div', 'hierarchy-card glass');
        card.style.animationDelay = `${0.07 * i}s`;

        const header = el('div', 'hierarchy-card__header');
        header.appendChild(el('span', 'hierarchy-card__root', `Root: "${h.root}"`));

        if (h.has_cycle) {
            header.appendChild(badge('Cycle', 'cycle'));
        } else {
            header.appendChild(badge('Tree', 'tree'));
            header.appendChild(badge(`Depth ${h.depth}`, 'depth'));
        }
        card.appendChild(header);

        if (h.has_cycle) {
            const notice = el('div', 'cycle-notice');
            notice.innerHTML = `<span class="cycle-icon">🔄</span> This group contains a cycle — no tree structure available.`;
            card.appendChild(notice);
        } else {
            card.appendChild(renderTreeNode(h.tree));
        }

        $hierarchies.appendChild(card);
    });

    // Invalid
    $invalidList.innerHTML = '';
    $invalidCount.textContent = data.invalid_entries.length;
    if (data.invalid_entries.length === 0) {
        $invalidList.appendChild(el('span', 'chip-empty', 'None ✓'));
    } else {
        data.invalid_entries.forEach(entry => {
            $invalidList.appendChild(chip(entry === '' ? '(empty string)' : entry, 'invalid'));
        });
    }

    // Duplicates
    $duplicateList.innerHTML = '';
    $dupCount.textContent = data.duplicate_edges.length;
    if (data.duplicate_edges.length === 0) {
        $duplicateList.appendChild(el('span', 'chip-empty', 'None ✓'));
    } else {
        data.duplicate_edges.forEach(edge => {
            $duplicateList.appendChild(chip(edge, 'duplicate'));
        });
    }

    // Raw JSON
    $rawJsonCode.textContent = JSON.stringify(data, null, 2);

    $results.hidden = false;
    setTimeout(() => $results.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
}

/* ── Tree renderer (recursive) ─────────────────────────────── */
function renderTreeNode(treeObj) {
    const ul = document.createElement('ul');
    ul.className = 'tree-view';

    for (const [name, children] of Object.entries(treeObj)) {
        const li = document.createElement('li');
        li.appendChild(el('span', 'node-badge', name));
        if (Object.keys(children).length > 0) {
            li.appendChild(renderTreeNode(children));
        }
        ul.appendChild(li);
    }
    return ul;
}

/* ── Helpers ───────────────────────────────────────────────── */
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls)            e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

function badge(text, variant) { return el('span', `badge badge--${variant}`, text); }
function chip(text, variant)  { return el('span', `chip chip--${variant}`,  text); }

function showLoader()    { $loader.hidden = false; }
function hideLoader()    { $loader.hidden = true; }
function hideResults()   { $results.hidden = true; }
function hideError()     { $errorSection.hidden = true; }
function showError(msg)  {
    $errorMessage.textContent = msg;
    $errorSection.hidden = false;
}
