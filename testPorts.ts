/** 別の worktree と同時にテストするときは、CUTLET_TEST_PORT を 100 以上離して指定する。 */
const base = Number(process.env.CUTLET_TEST_PORT ?? 4297);
export const ports = {
  game: base,
  studio: base + 1,
  projects: base + 13,
  electron: base + 40,
};
