// ================================================================
//  UPDATE THESE WITH YOUR ACTUAL CREDENTIALS BEFORE DEPLOYING
// ================================================================
const USER_ID             = 'tallapallivenkatadineshkumar_20122004';
const EMAIL_ID            = 'tt8374@srmist.edu.in';
const COLLEGE_ROLL_NUMBER = 'RA2311030010046';
// ================================================================

/**
 * Main processing function — takes the raw data array and returns
 * the complete response object per the BFHL spec.
 *
 * Processing rules (per spec):
 *  1. Trim each entry; validate with /^([A-Z])->([A-Z])$/ (single uppercase letters)
 *  2. Self-loops (A->A) → invalid
 *  3. Duplicate edges → only first occurrence used; push subsequent to duplicate_edges (once each)
 *  4. Multi-parent: first-encountered parent wins; later ones silently discarded
 *  5. Connected components → each becomes one hierarchy entry
 *  6. Cycle detection (DFS); cyclic group → has_cycle:true, tree:{}, no depth
 *  7. Pure-cycle group (no natural root) → lex-smallest node as root
 *  8. Depth = node count on longest root-to-leaf path
 *  9. Summary: total_trees, total_cycles, largest_tree_root (lex-smaller on tie)
 */
function processData(data) {
    const invalidEntries    = [];
    const duplicateEdges    = [];
    const duplicateEdgesSet = new Set();
    const seenEdges         = new Set();

    // child  → parent  (first-parent-wins rule enforced here)
    const parentMap   = {};
    // parent → [children] in insertion order
    const childrenMap = {};

    // Track all nodes in insertion order
    const nodeOrder = [];
    const nodeSet   = new Set();

    // ── Step 1: Parse, validate, deduplicate, enforce single-parent ──────────
    for (const rawEntry of data) {
        const entry   = typeof rawEntry === 'string' ? rawEntry : String(rawEntry);
        const trimmed = entry.trim();

        // Validate: exactly ONE uppercase letter, then ->, then ONE uppercase letter
        const match = trimmed.match(/^([A-Z])->([A-Z])$/);
        if (!match) {
            // Push the trimmed value (spec says trim first then validate)
            // For originally-empty entries, trimmed will be '' — that's correct.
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

        // Multi-parent: first parent wins; silently discard later ones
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

    // ── Step 2: Find connected components (BFS on undirected view) ───────────
    const undirected = {};
    for (const node of nodeSet) undirected[node] = [];
    for (const [child, parent] of Object.entries(parentMap)) {
        undirected[parent].push(child);
        undirected[child].push(parent);
    }

    const visited    = new Set();
    const components = [];

    for (const node of nodeOrder) {
        if (visited.has(node)) continue;
        const component = [];
        const queue     = [node];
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

    // ── Step 3: Build hierarchy objects ──────────────────────────────────────
    const hierarchies = [];

    for (const component of components) {
        // Root = node that never appears as a child in any accepted edge
        const roots = component.filter(
            n => !Object.prototype.hasOwnProperty.call(parentMap, n)
        );

        // Detect cycle: DFS within the component
        const hasCycle = detectCycle(component, childrenMap, parentMap);

        if (hasCycle) {
            // Pure cycle root = lex-smallest node
            const root = [...component].sort()[0];
            hierarchies.push({ root, tree: {}, has_cycle: true });
        } else {
            // There will be exactly one root for a DAG component
            // (multi-root per component is impossible given single-parent rule)
            const root  = roots.length > 0 ? roots[0] : [...component].sort()[0];
            const tree  = buildTree(root, childrenMap);
            const depth = calcDepth(root, childrenMap);
            hierarchies.push({ root, tree, depth });
        }
    }

    // ── Step 4: Summary ───────────────────────────────────────────────────────
    const trees  = hierarchies.filter(h => !h.has_cycle);
    const cycles = hierarchies.filter(h =>  h.has_cycle);

    let largestTreeRoot = '';
    let maxDepth        = 0;
    for (const t of trees) {
        if (
            t.depth > maxDepth ||
            (t.depth === maxDepth && (largestTreeRoot === '' || t.root < largestTreeRoot))
        ) {
            maxDepth        = t.depth;
            largestTreeRoot = t.root;
        }
    }

    return {
        user_id:              USER_ID,
        email_id:             EMAIL_ID,
        college_roll_number:  COLLEGE_ROLL_NUMBER,
        hierarchies,
        invalid_entries:      invalidEntries,
        duplicate_edges:      duplicateEdges,
        summary: {
            total_trees:       trees.length,
            total_cycles:      cycles.length,
            largest_tree_root: largestTreeRoot,
        },
    };
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

/**
 * Detect if any cycle exists within this component using DFS.
 * We only follow directed edges (childrenMap), starting from each unvisited node.
 */
function detectCycle(component, childrenMap, parentMap) {
    const componentSet = new Set(component);
    const globalVisited = new Set();
    const recStack      = new Set();

    function dfs(node) {
        globalVisited.add(node);
        recStack.add(node);
        for (const child of (childrenMap[node] || [])) {
            if (!componentSet.has(child)) continue;
            if (!globalVisited.has(child)) {
                if (dfs(child)) return true;
            } else if (recStack.has(child)) {
                return true; // back-edge → cycle
            }
        }
        recStack.delete(node);
        return false;
    }

    for (const node of component) {
        if (!globalVisited.has(node)) {
            if (dfs(node)) return true;
        }
    }
    return false;
}

/**
 * Build a nested tree object: { node: { child1: {...}, child2: {...} } }
 * Children are kept in insertion order (matching the spec example output).
 */
function buildTree(node, childrenMap) {
    const children = childrenMap[node] || [];
    const childObj = {};
    for (const child of children) {
        Object.assign(childObj, buildTree(child, childrenMap));
    }
    return { [node]: childObj };
}

/**
 * Depth = number of nodes on the longest root-to-leaf path.
 */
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
