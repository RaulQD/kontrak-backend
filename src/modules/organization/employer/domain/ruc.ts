// Pesos de SUNAT para los 10 primeros dígitos del RUC (módulo 11).
const WEIGHT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

/**
 * RUC válido: 11 dígitos y el último es el dígito verificador.
 * verificador = 11 − (suma ponderada mód 11); si da 10 es 0 y si da 11 es 1.
 */

export const isValidRuc = (ruc: string): boolean => {
  const regex = /^\d{11}$/;
  if (!regex.test(ruc)) return false;
  const sum = WEIGHT.reduce(
    (total, weight, index) => total + weight * Number(ruc[index]),
    0,
  );
  return (11 - (sum % 11)) % 10 === Number(ruc[10]);
};
