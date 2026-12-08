import fs from "node:fs";
import path from "node:path";

const emptyBook = () => ({ nextId: 1, items: [] });

export function createLineupStore(filePath) {
  function readBook() {
    if (!fs.existsSync(filePath)) return emptyBook();
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const book = JSON.parse(raw);
      if (!book || !Array.isArray(book.items)) throw new Error("阵容文件损坏");
      return {
        nextId: Number(book.nextId) || 1,
        items: book.items,
      };
    } catch {
      const backup = `${filePath}.${Date.now()}.broken`;
      fs.renameSync(filePath, backup);
      return emptyBook();
    }
  }

  function writeBook(book) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(book));
    fs.copyFileSync(temporary, filePath);
    fs.rmSync(temporary, { force: true });
  }

  return {
    list(roleId) {
      const items = readBook().items.filter((item) => String(item.roleId) === String(roleId));
      return items.sort((a, b) => Number(b.id) - Number(a.id));
    },
    create(body) {
      const book = readBook();
      if (book.items.filter((item) => String(item.roleId) === String(body.roleId)).length >= 50) {
        const error = new Error("最多只能新增50个阵容");
        error.status = 400;
        throw error;
      }
      const item = {
        ...body,
        id: book.nextId,
        teamName: String(body.teamName || body.name || "阵容").trim(),
        name: String(body.teamName || body.name || "阵容").trim(),
        useTeamId: Number(body.useTeamId || body.teamId || 1),
        teamId: Number(body.useTeamId || body.teamId || 1),
        savedAt: Date.now(),
      };
      book.nextId += 1;
      book.items.push(item);
      writeBook(book);
      return item;
    },
    update(id, patch) {
      const book = readBook();
      const item = book.items.find((entry) => String(entry.id) === String(id));
      if (!item) return null;
      if (patch.teamName != null) {
        item.teamName = String(patch.teamName).trim();
        item.name = item.teamName;
      }
      if (patch.petId !== undefined) item.petId = patch.petId;
      if (patch.pet !== undefined) item.pet = patch.pet;
      if (patch.petUId !== undefined) item.petUId = patch.petUId;
      writeBook(book);
      return item;
    },
    remove(id) {
      const book = readBook();
      const before = book.items.length;
      book.items = book.items.filter((entry) => String(entry.id) !== String(id));
      if (book.items.length === before) return false;
      writeBook(book);
      return true;
    },
  };
}
