/**
 * Grille spatiale plate (monde borné) : voisinages en O(1) au lieu de O(n²).
 * Les positions hors carte sont rangées dans la cellule de bord la plus proche.
 */
export class SpatialGrid<T extends { x: number; y: number }> {
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: T[][];
  /** Cellules non vides, pour vider la grille sans la parcourir entièrement. */
  private readonly used: number[] = [];

  constructor(
    width: number,
    height: number,
    private readonly cellSize: number,
  ) {
    this.cols = Math.max(1, Math.ceil(width / cellSize));
    this.rows = Math.max(1, Math.ceil(height / cellSize));
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }

  private gx(x: number): number {
    const g = Math.floor(x / this.cellSize);
    return g < 0 ? 0 : g >= this.cols ? this.cols - 1 : g || 0;
  }

  private gy(y: number): number {
    const g = Math.floor(y / this.cellSize);
    return g < 0 ? 0 : g >= this.rows ? this.rows - 1 : g || 0;
  }

  clear(): void {
    for (const i of this.used) this.cells[i].length = 0;
    this.used.length = 0;
  }

  insert(item: T): void {
    const i = this.gx(item.x) + this.gy(item.y) * this.cols;
    const c = this.cells[i];
    if (c.length === 0) this.used.push(i);
    c.push(item);
  }

  /** Remplit `out` (vidé d'abord) avec les éléments des cellules couvrant le disque, puis le renvoie. */
  query(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const x0 = this.gx(x - radius);
    const x1 = this.gx(x + radius);
    const y0 = this.gy(y - radius);
    const y1 = this.gy(y + radius);
    for (let gy = y0; gy <= y1; gy++) {
      const row = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        const c = this.cells[row + gx];
        for (let i = 0; i < c.length; i++) out.push(c[i]);
      }
    }
    return out;
  }
}
