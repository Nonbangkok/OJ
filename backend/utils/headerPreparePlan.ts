import { HEADER_CPP_PREPARE, type RunnableCommand } from '../constants';
import { isGraderSourceFilename } from './problemFilename';

/**
 * One step of the header build: a compiler run (`stage` says which of the
 * two), or the removal of workspace files that must be gone before the next
 * step runs.
 */
export type HeaderPrepareStep =
  | { kind: 'compile'; stage: 'compile' | 'link'; command: RunnableCommand }
  | { kind: 'remove'; files: readonly string[] };

/**
 * The header-problem build, shared by the judge (`submissionService`) and the
 * authoring runner so an authored header problem is verified by exactly the
 * build that will judge it. The grader files and the submitted header sit
 * side by side in one workspace; only the grader's C++ sources go on the
 * command line (headers arrive through `#include`):
 *
 *  1. `g++ -S` (compile proper only) with every file present;
 *  2. remove every grader file and the submitted header, so whatever the
 *     submission smuggled into the assembly (`.incbin "main.cpp"`) has
 *     nothing left to read;
 *  3. assemble + link the `.s` files into `binaryName`;
 *  4. remove the `.s` files, so no source is left at run time.
 *
 * Throws when the grader set has no C++ source or two sources would write
 * the same `.s` file: upload validation rules both out, so reaching either
 * here is a system fault, never the submission's.
 */
export function headerPrepareSteps(
  graderNames: readonly string[],
  sourceName: string,
  binaryName: string,
): HeaderPrepareStep[] {
  const cppSources = graderNames.filter(isGraderSourceFilename).sort();
  if (cppSources.length === 0) {
    throw new Error('header problem has no grader source to compile');
  }
  const assemblies = cppSources.map(HEADER_CPP_PREPARE.assemblyName);
  if (new Set(assemblies).size !== assemblies.length) {
    throw new Error('header problem grader sources share an assembly file name');
  }
  return [
    { kind: 'compile', stage: 'compile', command: HEADER_CPP_PREPARE.compileCommand(cppSources) },
    { kind: 'remove', files: [...graderNames, sourceName] },
    { kind: 'compile', stage: 'link', command: HEADER_CPP_PREPARE.linkCommand(assemblies, binaryName) },
    { kind: 'remove', files: assemblies },
  ];
}
