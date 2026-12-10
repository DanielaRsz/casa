import type { Unit } from "@/core/units";
import type { Nutrition } from "../schemas";

/**
 * Precio de referencia en centavos MXN por unidad base (kg, l o pieza) de cada ingrediente de los
 * menús de muestra. Solo se usa si el usuario no tiene un precio recordado para ese producto.
 */
export const SAMPLE_PRICES = {
  Aceite: 4500, Aguacate: 7000, Ajo: 12000, Arroz: 3200, Atún: 2600, Avena: 4500, Bistec: 18000,
  Bolillo: 300, Brócoli: 5500, Calabacita: 3500, "Carne molida": 16000, Cebolla: 3000, Chayote: 2500,
  Champiñón: 9000, "Chile poblano": 5000, "Chile serrano": 5000, Crema: 9000, "Crema de cacahuate": 12000,
  Espinaca: 5000, "Filete de tilapia": 13000, "Flor de calabaza": 8000, Frijol: 4200, Garbanzo: 5000,
  Granola: 9000, Huevo: 300, "Jamón de pavo": 16000, Jitomate: 3500, Leche: 2900, Lechuga: 3000,
  Lenteja: 4500, Limón: 4000, Manzana: 4500, Nopal: 3000, Nuez: 25000, "Pan integral": 7000, Papa: 3500,
  Pasta: 4000, "Pechuga de pollo": 13000, Pepino: 2500, "Pierna de pollo": 7500, Plátano: 2800,
  "Queso panela": 15000, Requesón: 9000, "Tomate verde": 3000, Tortilla: 2600, Tostada: 7000,
  Yogur: 5000, "Yogur griego": 9000, Zanahoria: 2500, Chía: 15000, Ejote: 4000, Fresa: 6000,
  "Leche deslactosada": 3200, "Yogur deslactosado": 5500,
} as const satisfies Record<string, number>;

export type SampleIngredientName = keyof typeof SAMPLE_PRICES;

/** Ingrediente para UNA persona: nombre, cantidad y unidad. */
export type SampleIngredient = readonly [name: SampleIngredientName, quantity: number, unit: Unit];

/** Platillo de muestra; `nutrition` es por persona. */
export type SampleDish = { name: string; ingredients: readonly SampleIngredient[]; nutrition: Nutrition };

/** Menú de muestra: 5 platillos por comida que rotan en los 15 días. */
export type SampleMenu = {
  id: string;
  title: string;
  description: string;
  desayuno: readonly SampleDish[];
  comida: readonly SampleDish[];
  cena: readonly SampleDish[];
};

/** Atajo para escribir la nutrición: kcal, proteína, carbohidratos, grasa y fibra. */
export const n = (kcal: number, protein_g: number, carbs_g: number, fat_g: number, fiber_g: number): Nutrition => ({
  kcal, protein_g, carbs_g, fat_g, fiber_g,
});
