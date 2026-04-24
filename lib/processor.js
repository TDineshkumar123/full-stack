// ================================================================
//  UPDATE THESE WITH YOUR ACTUAL CREDENTIALS BEFORE DEPLOYING
// ================================================================
const USER_ID = 'tallapallivenkatadineshkumar_20122004';
const EMAIL_ID = 'tt8374@srmist.edu.in';
const COLLEGE_ROLL_NUMBER = 'RA2311030010046';
// ================================================================

/**
 * Main processing function — takes the raw data array and returns
 * the complete response object per the BFHL spec.
 */
function processData(data) {
    const invalidEntries = [];
    const duplicateEdges = [];
    const duplicateEdgesSet = new Set();
    const seenEdges = new Set();
    const parentMap = {};       // child  → parent
    const childrenMap = {};     // parent → [children]
    const nodeOrder = [];       // insertion-order tracking
    const nodeSet = new Set();

    // ── Step 1: Parse, validate, deduplicate, enforce single-parent ──
    for (const rawEntry of data) {
        const entry = typeof rawEntry === 'string' ? rawEntry : String(rawEntry);
        const trimmed = entry.trim();

        // Validate: must be exactly  UPPERCASE -> UPPERCASE
        const match = trimmed.match(/^([A-Z])->([A-Z])$/);
        if (!match) {
            invalidEntries.push(trimmed);
            continue;
        }

        const [, parent, child] = match;

        // Self-loop → invalid
        if (parent === child) {
            invalidEntries.push(trimmed);
            continue;
        }

        const edge = `${parent}->${child}`;

        // Duplicate edge check
        if (seenEdges.has(edge)) {
            if (!duplicateEdgesSet.has(edge)) {
                duplicateEdgesSet.add(edge);
                duplicateEdges.push(edge);
            }
            continue;
        }
        seenEdges.add(edge);

        // Multi-parent: first parent wins, silently discard later ones
        if (Object.prototype.hasOwnProperty.call(parentMap, child)) {
            continue;
        }

        // Accept this edge
        parentMap[child] = parent;
        if (!childrenMap[parent]) childrenMap[parent] = [];
        childrenMap[parent].push(child);

        // Track node insertion order
        if (!nodeSet.has(parent)) { nodeSet.add(parent); nodeOrder.push(parent); }
        if (!nodeSet.has(child))  { nodeSet.add(child);  nodeOrder.push(child);  }
    }

    // ── Step 2: Find connected components via BFS on the undirected graph ──
    const undirected = {};
    for (const node of nodeSet) undirected[node] = [];
    for (const [child, parent] of Object.entries(parentMap)) {
        undirected[parent].push(child);
        undirected[child].push(parent);
    }

    const visited = new Set();
    const components = [];

    for (const node of nodeOrder) {
        if (visited.has(node)) continue;
        const component = [];
        const queue = [node];
        visited.add(node);
        while (queue.length > 0) {
            const curr = queue.shift();
            component.push(curr);
            for (const neighbour of (undirected[curr] || [])) {
                if (!visited.has(neighbour)) {
                    visited.add(neighbour);
                    queue.push(neighbour);
                }
            }
        }
        components.push(component);
    }

    // ── Step 3: Build hierarchy objects ──
    const hierarchies = [];

    for (const component of components) {
        // Root = node that never appears as a child
        const roots = component.filter(n => !Object.prototype.hasOwnProperty.call(parentMap, n));

        if (roots.length === 0) {
            // Pure cycle — every node is somebody's child
            const root = [...component].sort()[0]; // lex-smallest
            hierarchies.push({ root, tree: {}, has_cycle: true });
        } else {
            const root = roots[0];
            const tree  = buildTree(root, childrenMap);
            const depth = calcDepth(root, childrenMap);
            hierarchies.push({ root, tree, depth });
        }
    }

    // ── Step 4: Summary ──
    const trees  = hierarchies.filter(h => !h.has_cycle);
    const cycles = hierarchies.filter(h => h.has_cycle);

    let largestTreeRoot = '';
    let maxDepth = 0;
    for (const t of trees) {
        if (
            t.depth > maxDepth ||
            (t.depth === maxDepth && (largestTreeRoot === '' || t.root < largestTreeRoot))
        ) {
            maxDepth = t.depth;
            largestTreeRoot = t.root;
        }
    }

    return {
        user_id: USER_ID,
        email_id: EMAIL_ID,
        college_roll_number: COLLEGE_ROLL_NUMBER,
        hierarchies,
        invalid_entries: invalidEntries,
        duplicate_edges: duplicateEdges,
        summary: {
            total_trees: trees.length,
            total_cycles: cycles.length,
            largest_tree_root: largestTreeRoot,
        },
    };
}

/* ── Helpers ────────────────────────────────────────────────── */

function buildTree(node, childrenMap) {
    const children = (childrenMap[node] || []).slice().sort();
    const childObj = {};
    for (const child of children) {
        Object.assign(childObj, buildTree(child, childrenMap));
    }
    return { [node]: childObj };
}

function calcDepth(node, childrenMap) {
    const children = childrenMap[node] || [];
    if (children.length === 0) return 1;
    let max = 0;
    for (const child of children) {
        max = Math.max(max, calcDepth(child, childrenMap));
    }
    return 1 + max;
}

module.exports = { processData };
