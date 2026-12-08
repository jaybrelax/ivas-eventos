import { validarCpf } from "@/lib/cpf";

/** CPF e data de nascimento: obrigatórios para concluir o cadastro de participante (o endereço é opcional). */
export function conferirDadosObrigatorios(form: FormData): string | null {
  const cpf = String(form.get("cpf") ?? "").replace(/\D/g, "");
  if (!cpf) return "Informe o CPF.";
  if (!validarCpf(cpf)) return "CPF inválido. Confira os números.";
  const nascimento = String(form.get("data_nascimento") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) return "Informe a data de nascimento.";
  if (nascimento > new Date().toISOString().slice(0, 10)) return "A data de nascimento não pode ser no futuro.";
  return null;
}
