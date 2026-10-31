#!/usr/bin/env python3
"""Validate specification structure, not application correctness.

Standard library only. No network, dependency installation, or shell execution.
Run from any directory: python3 /path/to/scripts/validate_spec.py
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
STATUSES = {'planned', 'in_progress', 'blocked', 'in_review', 'done', 'deferred'}
REQUIRED = [
    'README_START_HERE.md', 'PRD.md', 'CLAUDE.md',
    *[f'docs/{name}.md' for name in [
        'FEATURES', 'FEATURE_COVERAGE', 'ARCHITECTURE', 'DATA_MODEL',
        'STATE_MACHINES', 'PERMISSIONS', 'DESIGN_SPEC', 'SECURITY', 'TEST_PLAN',
        'ROADMAP', 'INTEGRATIONS', 'OPERATIONS', 'DECISIONS', 'SOURCES']],
    *[f'tasks/{name}' for name in [
        'features.json', 'modules.json', 'backlog.json', 'test-contracts.json',
        'BACKLOG.md', 'PROGRESS.md', 'HANDOFF.md', 'EVIDENCE_SCHEMA.md']],
    *[f'prompts/{name}.md' for name in ['START', 'CONTINUE', 'REVIEW']],
]

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--initial', action='store_true',
                        help='Also require every application requirement/task to be unimplemented.')
    parser.add_argument('--report', type=Path, help='Optional JSON report output path.')
    args = parser.parse_args()
    errors: list[str] = []
    checks: list[str] = []

    def require(condition: bool, message: str) -> None:
        if not condition:
            errors.append(message)

    def load(relative: str) -> Any:
        try:
            return json.loads((ROOT / relative).read_text(encoding='utf-8'))
        except (OSError, ValueError) as exc:
            errors.append(f'Cannot read JSON {relative}: {exc}')
            return None

    for name in REQUIRED:
        require((ROOT / name).is_file(), f'Missing required file: {name}')
    checks.append('Required document and prompt files')

    ff = load('tasks/features.json')
    modules = load('tasks/modules.json')
    bb = load('tasks/backlog.json')
    tt = load('tasks/test-contracts.json')
    if any(value is None for value in (ff, modules, bb, tt)):
        print('\n'.join(errors), file=sys.stderr)
        return 1
    try:
        features = ff['features']
        tasks = bb['tasks']
        contracts = tt['feature_contracts']
        critical = tt['critical_scenarios']
        fm = {f['id']: f for f in features}
        tm = {t['id']: t for t in tasks}
        mm = {m['code']: m for m in modules}
    except (KeyError, TypeError) as exc:
        print(f'Invalid specification JSON shape: {exc}', file=sys.stderr)
        return 1

    require(len(fm) == len(features), 'Duplicate feature IDs')
    require(len(tm) == len(tasks), 'Duplicate task IDs')
    require(len(mm) == len(modules), 'Duplicate module codes')
    require(len({c['id'] for c in contracts}) == len(contracts), 'Duplicate test contract IDs')
    require(len({c['id'] for c in critical}) == len(critical), 'Duplicate critical scenario IDs')
    checks.append('Unique feature, module, task and test-contract identifiers')

    assignment: Counter[str] = Counter()
    module_assignment: Counter[str] = Counter()
    for m in modules:
        for fid in m['feature_ids']:
            module_assignment[fid] += 1
            require(fid in fm, f"Module {m['code']} references unknown feature {fid}")
            if fid in fm:
                require(fm[fid]['module'] == m['code'], f'Wrong module for {fid}')
                require(fm[fid]['phase'] == m['phase'], f'Module phase mismatch for {fid}')

    for f in features:
        fid = f['id']
        require(bool(re.fullmatch(r'[A-Z]+-\d{3}', fid)), f'Invalid feature ID: {fid}')
        require(bool(f.get('acceptance', '').strip()), f'Missing acceptance: {fid}')
        require(f['status'] in STATUSES, f'Unknown feature status: {fid}')
        require(module_assignment[fid] == 1, f'Feature must appear in exactly one module: {fid}')
        if f['status'] == 'done':
            require(bool(f.get('evidence')), f'Done feature lacks evidence: {fid}')
        if args.initial:
            require(f['status'] == 'planned' and not f.get('evidence'),
                    f'Initial package falsely reports application progress: {fid}')

    for t in tasks:
        tid = t['id']
        require(t['status'] in STATUSES, f'Unknown task status: {tid}')
        require(bool(t.get('acceptance')), f'Missing task acceptance: {tid}')
        require(bool(t.get('verification_commands')), f'Missing verification commands: {tid}')
        for doc in t.get('documents', []):
            require((ROOT / doc).is_file(), f'Task {tid} references missing document {doc}')
        for fid in t['feature_ids']:
            assignment[fid] += 1
            require(fid in fm, f'Task {tid} references unknown feature {fid}')
            if fid in fm:
                require(fm[fid]['phase'] == t['phase'], f'Task phase mismatch: {tid}/{fid}')
        for dep in t['depends_on']:
            require(dep in tm, f'Unknown dependency: {tid} -> {dep}')
            require(dep != tid, f'Self dependency: {tid}')
            if dep in tm:
                require(int(tm[dep]['phase'][1:]) <= int(t['phase'][1:]),
                        f'Forward phase dependency: {tid} -> {dep}')
        if args.initial:
            require(t['status'] == 'planned' and not t.get('evidence'),
                    f'Initial package falsely reports task completion: {tid}')
        if t['status'] == 'done':
            require(bool(t.get('evidence')), f'Done task lacks evidence: {tid}')
            require(t.get('review', {}).get('status') == 'passed', f'Done task lacks passed review: {tid}')
            for dep in t['depends_on']:
                require(dep in tm and tm[dep]['status'] == 'done',
                        f'Done task has unfinished dependency: {tid} -> {dep}')
            for fid in t['feature_ids']:
                require(fid in fm and fm[fid]['status'] == 'done',
                        f'Done task has unfinished feature: {tid} -> {fid}')
            for ev in t.get('evidence', []):
                require(isinstance(ev, dict), f'Task evidence must be structured: {tid}')
                if isinstance(ev, dict):
                    for key in ('kind', 'recorded_at', 'environment', 'summary', 'artifact_path'):
                        require(bool(ev.get(key)), f'Missing evidence field {key}: {tid}')
                    if ev.get('kind') == 'command':
                        require(bool(ev.get('command')) and isinstance(ev.get('exit_code'), int),
                                f'Command evidence needs command and integer exit_code: {tid}')
            # A narrative claim is not proof: at least one recorded command must have actually succeeded.
            # The acceptance proof is the task's own verify:task run and its report, not an arbitrary passing command.
            require(any(isinstance(ev, dict) and ev.get('kind') == 'command' and ev.get('exit_code') == 0
                        and re.search(rf'verify:task(?: --)? {re.escape(tid)}$', str(ev.get('command', '')))
                        and ev.get('artifact_path') == f'artifacts/verify/{tid}.json'
                        for ev in t.get('evidence', [])), f'Done task lacks a passing verify:task {tid} result: {tid}')
        if t['status'] == 'blocked':
            require(bool(t.get('blockers')), f'Blocked task lacks blocker details: {tid}')
    for fid in fm:
        require(assignment[fid] == 1, f'Feature must map to exactly one owning task: {fid}')
    checks.append('Complete one-to-one requirement ownership and valid document references')

    colors: dict[str, int] = {}
    def visit(tid: str, trail: list[str]) -> None:
        if colors.get(tid) == 1:
            errors.append('Dependency cycle: ' + ' -> '.join(trail + [tid]))
            return
        if colors.get(tid) == 2 or tid not in tm:
            return
        colors[tid] = 1
        for dep in tm[tid]['depends_on']:
            visit(dep, trail + [tid])
        colors[tid] = 2
    for tid in tm:
        visit(tid, [])
    checks.append('Dependency graph is acyclic and respects phase direction')

    contract_counts: Counter[str] = Counter()
    for c in contracts:
        fid = c['feature_id']
        contract_counts[fid] += 1
        require(fid in fm, f"Contract {c['id']} references unknown feature")
        require(c['task_id'] in tm and fid in tm[c['task_id']]['feature_ids'],
                f"Contract ownership mismatch: {c['id']}")
        require(bool(c.get('required_layers')), f"No verification layers: {c['id']}")
        if args.initial:
            require(c['status'] == 'planned' and not c.get('execution_evidence'),
                    f"Initial contract incorrectly reports executed tests: {c['id']}")
        if fid in fm and fm[fid]['status'] == 'done':
            require(c['status'] == 'passed' and bool(c.get('implemented_test_paths'))
                    and bool(c.get('execution_evidence')), f'Done feature lacks executed tests: {fid}')
            for path in c.get('implemented_test_paths', []):
                require((ROOT / path).is_file(), f"Contract {c['id']} test path does not exist: {path}")
            coverage = c.get('layer_coverage', {})
            for layer in c.get('required_layers', []):
                cover = coverage.get(layer)
                waived = isinstance(cover, dict) and bool(str(cover.get('waived', '')).strip())
                covered = isinstance(cover, list) and bool(cover) and all(x in c.get('implemented_test_paths', []) for x in cover)
                require(waived or covered, f"Contract {c['id']} required layer lacks tests or a recorded waiver: {layer}")
    for fid in fm:
        require(contract_counts[fid] == 1, f'Feature lacks unique acceptance contract: {fid}')
    checks.append('Every feature maps to a planned acceptance test contract')

    feature_doc = (ROOT / 'docs/FEATURES.md').read_text(encoding='utf-8')
    for fid in fm:
        require(bool(re.search(r'\b' + re.escape(fid) + r'\b', feature_doc)),
                f'Feature missing from readable catalog: {fid}')
    test_doc = (ROOT / 'docs/TEST_PLAN.md').read_text(encoding='utf-8')
    for c in critical:
        require(c['id'] in test_doc, f"Critical scenario missing from test plan: {c['id']}")
    gates = [t for t in tasks if t['kind'] == 'phase_gate']
    require({t['phase'] for t in gates} == {f'P{i}' for i in range(9)}, 'Missing phase gate')
    for g in gates:
        members = {t['id'] for t in tasks if t['phase'] == g['phase'] and t['kind'] == 'implementation'}
        require(members.issubset(set(g['depends_on'])), f"Incomplete phase gate: {g['id']}")
    checks.append('Readable catalogs, critical scenarios and nine phase gates agree')

    claude_lines = len((ROOT / 'CLAUDE.md').read_text(encoding='utf-8').splitlines())
    require(claude_lines < 200, 'CLAUDE.md exceeds the compact instruction target')
    sources = (ROOT / 'docs/SOURCES.md').read_text(encoding='utf-8')
    defined_sources = set(re.findall(r'\| (S\d{2}) \|', sources))
    for p in ROOT.rglob('*.md'):
        # Vendored and generated trees are not specification documents.
        if {'node_modules', '.next', 'artifacts'} & set(p.relative_to(ROOT).parts):
            continue
        text = p.read_text(encoding='utf-8')
        for sid in re.findall(r'\[(S\d{2})\]', text):
            require(sid in defined_sources, f'Undefined source {sid} in {p.relative_to(ROOT)}')
        for target in re.findall(r'\]\(([^)]+)\)', text):
            if target.startswith(('https://', 'http://', '#', 'mailto:')):
                continue
            dest = target.split('#')[0]
            if dest:
                require((p.parent / dest).exists(), f'Broken relative link in {p.name}: {target}')
    checks.append('Compact agent instructions, defined source IDs and relative links')

    report = {
        'scope': 'Specification structural consistency only; no application was built or tested.',
        'result': 'PASS' if not errors else 'FAIL',
        'counts': {'requirements': len(features), 'modules': len(modules), 'tasks': len(tasks),
                   'implementation_tasks': len(tasks) - len(gates), 'phase_gates': len(gates),
                   'acceptance_contracts': len(contracts), 'critical_scenarios': len(critical),
                   'claude_md_lines': claude_lines},
        'checks': checks, 'errors': errors,
    }
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2))
    return 1 if errors else 0

if __name__ == '__main__':
    raise SystemExit(main())
