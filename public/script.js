/* ═══════════════════════════════════════════════════════════════
   BFHL Explorer — Frontend Logic
   ═══════════════════════════════════════════════════════════════ */

const API_URL = window.location.origin + '/bfhl';

/* ── DOM refs ──────────────────────────────────────────────── */
const $input        = document.getElementById('data-input');
const $btnExample   = document.getElementById('btn-example');
const $btnClear     = document.getElementById('btn-clear');
const $btnSubmit    = document.getElementById('btn-submit');
const $btnCopy      = document.getElementById('btn-copy');
const $loader       = document.getElementById('loader');
const $errorSection = document.getElementById('error-section');
const $errorMessage = document.getElementById('error-message');
const $results      = document.getElementById('results-section');
const $userInfoGrid = document.getElementById('user-info-grid');
const $statTrees    = document.getElementById('stat-trees-val');
const $statCycles   = document.getElementById('stat-cycles-val');
const $statLargest  = document.getElementById('stat-largest-val');
const $hierarchies  = document.getElementById('hierarchies-grid');
const $invalidList  = document.getElementById('invalid-list');
const $duplicateList= document.getElementById('duplicate-list');
const $rawJsonCode  = document.getElementById('raw-json-code');

/* ── Example data ──────────────────────────────────────────── */
const EXAMPLE_DATA = `A->B, A->C, B->D, C->E, E->F
X->Y, Y->Z, Z->X
P->Q, Q->R
G->H, G->H, G->I
hello, 1->2, A->`;

/* ── Events ────────────────────────────────────────────────── */
$btnExample.addEventListener('click', () => {
    $input.value = EXAMPLE_DATA;
    $input.focus();
});

$btnClear.addEventListener('click', () => {
    $input.value = '';
    hideResults();
    hideError();
    $input.focus();
});

$btnSubmit.addEventListener('click', handleSubmit);

$input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleSubmit();
});

$btnCopy.addEventListener('click', (e) => {
    e.stopPropagation();
    const text = $rawJsonCode.textContent;
    navigator.clipboard.writeText(text).then(() => {
        $btnCopy.textContent = '✓ Copied';
        setTimeout(() => { $btnCopy.textContent = 'Copy'; }, 2000);
    });
});

/* ── Submit Handler ────────────────────────────────────────── */
async function handleSubmit() {
    const raw = $input.value.trim();
    if (!raw) {
        showError('Please enter at least one node edge.');
        return;
    }

    // Parse: split by commas and newlines, trim each, filter empty
    const dataArray = raw
        .split(/[,\n]+/)
        .map(s => s.trim())
        .filter(Boolean);

    hideError();
    hideResults();
    showLoader();

    try {
        const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: dataArray }),
        });

        if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || `Server responded with ${res.status}`);
        }

        const result = await res.json();
        renderResults(result);
    } catch (err) {
        showError(err.message || 'Failed to reach the API. Check your connection.');
    } finally {
        hideLoader();
    }
}

/* ── Render Results ────────────────────────────────────────── */
function renderResults(data) {
    // User info
    $userInfoGrid.innerHTML = '';
    const infoFields = [
        ['User ID',       data.user_id],
        ['Email',         data.email_id],
        ['Roll Number',   data.college_roll_number],
    ];
    for (const [label, value] of infoFields) {
        const item = el('div', 'info-item');
        item.appendChild(el('span', 'info-item__label', label));
        item.appendChild(el('span', 'info-item__value', value));
        $userInfoGrid.appendChild(item);
    }

    // Summary stats
    $statTrees.textContent  = data.summary.total_trees;
    $statCycles.textContent = data.summary.total_cycles;
    $statLargest.textContent = data.summary.largest_tree_root || '—';

    // Colour-code stat cards
    colourStat('stat-trees',  data.summary.total_trees  > 0 ? '--emerald' : null);
    colourStat('stat-cycles', data.summary.total_cycles > 0 ? '--rose'    : null);

    // Hierarchies
    $hierarchies.innerHTML = '';
    data.hierarchies.forEach((h, i) => {
        const card = el('div', 'hierarchy-card glass animate-in');
        card.style.animationDelay = `${0.08 * (i + 1)}s`;

        // Header
        const header = el('div', 'hierarchy-card__header');
        header.appendChild(el('span', 'hierarchy-card__root', `Root "${h.root}"`));

        if (h.has_cycle) {
            header.appendChild(badge('Cycle', 'cycle'));
        } else {
            header.appendChild(badge('Tree', 'tree'));
            header.appendChild(badge(`Depth ${h.depth}`, 'depth'));
        }
        card.appendChild(header);

        // Tree or cycle
        if (h.has_cycle) {
            const notice = el('div', 'cycle-notice');
            notice.innerHTML = `<span class="cycle-icon">🔄</span> This group contains a cycle — no tree structure available.`;
            card.appendChild(notice);
        } else {
            card.appendChild(renderTree(h.tree));
        }

        $hierarchies.appendChild(card);
    });

    // Invalid entries
    $invalidList.innerHTML = '';
    if (data.invalid_entries.length === 0) {
        $invalidList.appendChild(el('span', 'chip-empty', 'None'));
    } else {
        for (const entry of data.invalid_entries) {
            $invalidList.appendChild(chip(entry || '(empty)', 'invalid'));
        }
    }

    // Duplicate edges
    $duplicateList.innerHTML = '';
    if (data.duplicate_edges.length === 0) {
        $duplicateList.appendChild(el('span', 'chip-empty', 'None'));
    } else {
        for (const edge of data.duplicate_edges) {
            $duplicateList.appendChild(chip(edge, 'duplicate'));
        }
    }

    // Raw JSON
    $rawJsonCode.textContent = JSON.stringify(data, null, 2);

    // Show
    $results.hidden = false;

    // Scroll to results
    setTimeout(() => {
        $results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
}

/* ── Tree Renderer (recursive) ─────────────────────────────── */
function renderTree(treeObj) {
    const ul = document.createElement('ul');
    ul.className = 'tree-view';

    for (const [nodeName, children] of Object.entries(treeObj)) {
        const li = document.createElement('li');

        const nodeBadge = el('span', 'node-badge', nodeName);
        li.appendChild(nodeBadge);

        const childKeys = Object.keys(children);
        if (childKeys.length > 0) {
            li.appendChild(renderTree(children));
        }

        ul.appendChild(li);
    }

    return ul;
}

/* ── Helpers ────────────────────────────────────────────────── */
function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
}

function badge(text, variant) {
    return el('span', `badge badge--${variant}`, text);
}

function chip(text, variant) {
    return el('span', `chip chip--${variant}`, text);
}

function colourStat(id, tokenName) {
    const card = document.getElementById(id);
    if (!card) return;
    if (tokenName) {
        card.style.setProperty('--stat-accent', `var(${tokenName})`);
    }
}

function showLoader()  { $loader.hidden = false; }
function hideLoader()  { $loader.hidden = true;  }
function showError(msg) {
    $errorMessage.textContent = msg;
    $errorSection.hidden = false;
}
function hideError()   { $errorSection.hidden = true; }
function hideResults() { $results.hidden = true; }
