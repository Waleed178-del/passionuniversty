export function cleanStudentSearch(value: string): string {
  return value
    .trim()
    .replace(/[,%()]/g, " ")
    .slice(0, 100);
}
