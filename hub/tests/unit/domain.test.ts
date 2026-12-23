import { describe, expect, it } from "vitest";
import { deadlineState } from "@/lib/domain";
import { MAX_BYTES, checkFileMeta, safeFileName, sniff } from "@/lib/files";
import { requestSchema } from "@/features/requests/schema";

const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));
const valid = { requester_name: "Pessoa Teste", requester_contact: "ramal 1", department_id: "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90",
  category_id: "2", title: "Placas", description: "Texto longo o bastante", desired_date: "2099-01-01", deadline_reason: "Evento",
  suggested_priority: "normal", details: { quantidade: "10", intruso: "x" } };

describe("formulário", () => {
  it("aceita dados válidos e descarta campos que não são da categoria", () => {
    expect(requestSchema.parse(valid).details).toEqual({ quantidade: "10" });
  });
  it("recusa data passada, prioridade inventada e texto só com espaços", () => {
    for (const patch of [{ desired_date: "2000-01-01" }, { suggested_priority: "critica" }, { title: "     " }, { category_id: "9" }])
      expect(requestSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});

describe("arquivos", () => {
  it("confere o conteúdo, não só a extensão", () => {
    expect(sniff(bytes("%PDF-1.7 abc"), "a.pdf")).toBe("application/pdf");
    expect(sniff(bytes("<script></script>"), "a.png")).toBeNull();
    expect(sniff(bytes("%PDF-1.7 abc"), "a.exe")).toBeNull();
    const zip = "PK\x03\x04[Content_Types].xml word/document.xml";
    expect(sniff(bytes(zip), "a.docx")).toContain("wordprocessingml");
    expect(sniff(bytes(zip), "a.xlsx")).toBeNull();
    expect(sniff(bytes(zip + " word/vbaProject.bin"), "a.docx")).toBeNull();
  });
  it("limita tamanho, formato e nomes", () => {
    expect(checkFileMeta({ name: "a.pdf", size: MAX_BYTES + 1 })).toContain("10 MB");
    expect(checkFileMeta({ name: "a.svg", size: 10 })).toContain("formato");
    expect(safeFileName("../../etc/<a>.pdf")).not.toMatch(/[/<>]/);
  });
});

describe("prazos", () => {
  const r = { status: "em_producao" as const, desired_date: "2030-01-10", confirmed_date: null };
  it("usa a previsão confirmada quando existe", () => {
    expect(deadlineState(r, "2030-01-11")).toBe("vencido");
    expect(deadlineState(r, "2030-01-08")).toBe("proximo");
    expect(deadlineState({ ...r, confirmed_date: "2030-02-01" }, "2030-01-11")).toBe("ok");
    expect(deadlineState({ ...r, status: "finalizada" }, "2030-01-11")).toBe("encerrada");
  });
});
