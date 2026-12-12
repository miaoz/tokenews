// Used in the independent health job before any dependencies are installed.
export const CURRENT_BOARDS = {
  aa_intelligence_index: { id:'aa_intelligence_index_v5_0_2', version:'5.0.2', name:'Artificial Analysis Intelligence Index v5.0.2', metric:'Intelligence Index' },
  terminal_bench_4: { id:'terminal_bench_v4_1', version:'4.1', name:'Terminal-Bench 4.1', metric:'Resolution Rate %' },
  aa_terminal_bench_4: { id:'aa_terminal_bench_v4_1', version:'4.1', name:'Terminal-Bench 4.1 (AA)', metric:'Resolution Rate %' },
  arena_code: { id:'arena_code_current', version:null, name:'Code Arena | WebDev Overall', metric:'Arena Score' },
  arena_agent_mode: { id:'arena_agent_mode_current', version:null, name:'Agent Arena | Overall', metric:'Net Improvement %' },
  aa_coding_agent_index: { id:'aa_coding_agent_index_v2_1', version:'2.1', name:'Artificial Analysis Coding Agent Index v2.1', metric:'Coding Agent Index' },
  open_design_arena: { id:'open_design_arena_current', version:null, name:'OpenDesign Arena | Quality', metric:'Average task score' },
  vals_vibe_code: { id:'vals_vibe_code_v1_1_1', version:'1.1.1', name:'Vals AI · Vibe Code Bench v1.1.1', metric:'Mean app test pass rate %' },
  vals_programbench: { id:'vals_programbench_v1', version:'1', name:'Vals AI · ProgramBench', metric:'Raw Pass Rate %' },
};
export function publicationSources(manifest) {
  const sources=[...manifest.sources.filter(s=>!s.auditOnly),...manifest.publicationOnly];
  const names=new Set(sources.map(s=>s.board));
  if(names.size!==sources.length || names.size!==Object.keys(CURRENT_BOARDS).length ||
    sources.some(s=>!Object.hasOwn(CURRENT_BOARDS,s.board))) throw Error('Invalid published board manifest');
  return sources;
}
