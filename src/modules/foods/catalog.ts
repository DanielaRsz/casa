import { normalizeName } from "@/core/normalize";
import type { Unit } from "@/core/units";
import type { Nutrition } from "@/modules/menu/schemas";

export type FoodCategory =
  | "verdura" | "fruta" | "proteina" | "lacteo" | "cereal" | "leguminosa" | "grasa" | "bebida" | "dulce" | "procesado" | "condimento";

/** Etiquetas que usa el asesor para relacionar un alimento con los padecimientos. */
export type FoodTag =
  | "azucar" | "refinado" | "embutido" | "frito" | "picante" | "visceras" | "marisco" | "sodio" | "fodmap" | "hierro"
  | "fibra" | "proteina" | "grasa-buena" | "grasa-saturada" | "lacteo" | "cafeina" | "alcohol" | "acido";

export type Food = {
  name: string;
  key: string;
  aliases: string[];
  category: FoodCategory;
  emoji: string;
  /** Nutrición por 100 g (o 100 ml). */
  per100: Nutrition;
  unit: Unit;
  /** Gramos de 1 pieza o 1 paquete, si aplica. */
  pieceG?: number;
  tags: FoodTag[];
};

type Row = [
  name: string,
  category: FoodCategory,
  emoji: string,
  macros: [kcal: number, protein: number, carbs: number, fat: number, fiber: number],
  unit: Unit,
  pieceG?: number,
  tags?: FoodTag[],
  aliases?: string[],
];

// Valores aproximados por 100 g de porción comestible (crudo, salvo que se indique), tomados de
// tablas de composición de alimentos comunes en México. Sirven de referencia, no de etiqueta.
const ROWS: Row[] = [
  // Verduras
  ["Jitomate", "verdura", "🍅", [18, 0.9, 3.9, 0.2, 1.2], "kg", 120, ["acido"], ["tomate rojo", "tomate"]],
  ["Tomate verde", "verdura", "🟢", [32, 1, 5.8, 1, 1.9], "kg", 40, ["acido"], ["tomatillo"]],
  ["Cebolla", "verdura", "🧅", [40, 1.1, 9.3, 0.1, 1.7], "pieza", 150, ["fodmap"], ["cebolla blanca", "cebolla morada"]],
  ["Ajo", "verdura", "🧄", [149, 6.4, 33, 0.5, 2.1], "pieza", 40, ["fodmap"], ["cabeza de ajo", "diente de ajo"]],
  ["Chile serrano", "verdura", "🌶️", [32, 1.7, 6.7, 0.4, 3.7], "g", 6, ["picante"]],
  ["Chile jalapeño", "verdura", "🌶️", [29, 0.9, 6.5, 0.4, 2.8], "g", 15, ["picante"], ["jalapeno"]],
  ["Chile poblano", "verdura", "🫑", [20, 0.9, 4.6, 0.2, 1.7], "pieza", 120],
  ["Chile chipotle", "condimento", "🌶️", [90, 2, 12, 4, 5], "paquete", 200, ["picante", "sodio"], ["chipotle", "chipotle en adobo"]],
  ["Nopal", "verdura", "🌵", [16, 1.3, 3.3, 0.1, 2.2], "pieza", 80, ["fibra"], ["nopales"]],
  ["Calabacita", "verdura", "🥒", [17, 1.2, 3.1, 0.3, 1], "kg", 200, [], ["calabaza"]],
  ["Zanahoria", "verdura", "🥕", [41, 0.9, 9.6, 0.2, 2.8], "kg", 70],
  ["Papa", "verdura", "🥔", [77, 2, 17, 0.1, 2.2], "kg", 170, [], ["patata"]],
  ["Camote", "verdura", "🍠", [86, 1.6, 20, 0.1, 3], "kg", 200, ["fibra"]],
  ["Elote", "verdura", "🌽", [86, 3.3, 19, 1.4, 2.7], "pieza", 200, [], ["maiz", "granos de elote"]],
  ["Brócoli", "verdura", "🥦", [34, 2.8, 6.6, 0.4, 2.6], "pieza", 300, ["fibra"], ["brocoli"]],
  ["Coliflor", "verdura", "🥦", [25, 1.9, 5, 0.3, 2], "pieza", 500, ["fodmap"]],
  ["Espinaca", "verdura", "🥬", [23, 2.9, 3.6, 0.4, 2.2], "paquete", 250, ["hierro", "fibra"]],
  ["Acelga", "verdura", "🥬", [19, 1.8, 3.7, 0.2, 1.6], "paquete", 300, ["hierro"]],
  ["Lechuga", "verdura", "🥬", [15, 1.4, 2.9, 0.2, 1.3], "pieza", 400, [], ["lechuga romana", "lechuga orejona"]],
  ["Pepino", "verdura", "🥒", [15, 0.7, 3.6, 0.1, 0.5], "pieza", 300],
  ["Chayote", "verdura", "🥒", [19, 0.8, 4.5, 0.1, 1.7], "pieza", 250],
  ["Ejote", "verdura", "🫛", [31, 1.8, 7, 0.2, 2.7], "kg", undefined, ["fibra"]],
  ["Champiñón", "verdura", "🍄", [22, 3.1, 3.3, 0.3, 1], "paquete", 250, ["fodmap"], ["champinon", "hongo", "seta"]],
  ["Pimiento morrón", "verdura", "🫑", [26, 1, 6, 0.3, 2.1], "pieza", 150, [], ["morron", "pimiento"]],
  ["Col", "verdura", "🥬", [25, 1.3, 5.8, 0.1, 2.5], "pieza", 900, [], ["repollo"]],
  ["Cilantro", "verdura", "🌿", [23, 2.1, 3.7, 0.5, 2.8], "paquete", 50],
  ["Chícharo", "verdura", "🫛", [81, 5.4, 14.5, 0.4, 5.7], "kg", undefined, ["fodmap", "fibra"], ["chicharo", "guisante"]],
  ["Betabel", "verdura", "🟣", [43, 1.6, 9.6, 0.2, 2.8], "pieza", 150, [], ["remolacha"]],
  ["Rábano", "verdura", "🔴", [16, 0.7, 3.4, 0.1, 1.6], "paquete", 200, [], ["rabano"]],
  ["Verdolaga", "verdura", "🌿", [20, 2, 3.4, 0.4, 1.5], "paquete", 300, ["hierro"]],
  // Frutas
  ["Plátano", "fruta", "🍌", [89, 1.1, 22.8, 0.3, 2.6], "pieza", 120, [], ["platano", "banana", "platano macho"]],
  ["Manzana", "fruta", "🍎", [52, 0.3, 13.8, 0.2, 2.4], "pieza", 180, ["fodmap", "fibra"]],
  ["Naranja", "fruta", "🍊", [47, 0.9, 11.8, 0.1, 2.4], "kg", 180, ["acido"]],
  ["Limón", "fruta", "🍋", [29, 1.1, 9.3, 0.3, 2.8], "kg", 60, ["acido"], ["limon"]],
  ["Papaya", "fruta", "🧡", [43, 0.5, 10.8, 0.3, 1.7], "pieza", 1500],
  ["Mango", "fruta", "🥭", [60, 0.8, 15, 0.4, 1.6], "pieza", 300, ["fodmap"]],
  ["Sandía", "fruta", "🍉", [30, 0.6, 7.6, 0.2, 0.4], "pieza", 5000, ["fodmap"], ["sandia"]],
  ["Melón", "fruta", "🍈", [34, 0.8, 8.2, 0.2, 0.9], "pieza", 1500, [], ["melon"]],
  ["Piña", "fruta", "🍍", [50, 0.5, 13.1, 0.1, 1.4], "pieza", 1500, [], ["pina"]],
  ["Fresa", "fruta", "🍓", [32, 0.7, 7.7, 0.3, 2], "kg"],
  ["Guayaba", "fruta", "🍐", [68, 2.6, 14.3, 1, 5.4], "kg", 60, ["fibra"]],
  ["Pera", "fruta", "🍐", [57, 0.4, 15, 0.1, 3.1], "pieza", 180, ["fodmap"]],
  ["Uva", "fruta", "🍇", [69, 0.7, 18, 0.2, 0.9], "kg"],
  ["Mandarina", "fruta", "🍊", [53, 0.8, 13.3, 0.3, 1.8], "kg", 90],
  ["Tuna", "fruta", "🌵", [41, 0.7, 9.6, 0.5, 3.6], "pieza", 100, ["fibra"]],
  ["Aguacate", "grasa", "🥑", [160, 2, 8.5, 14.7, 6.7], "pieza", 170, ["grasa-buena", "fibra"], ["palta"]],
  // Proteínas animales
  ["Huevo", "proteina", "🥚", [143, 12.6, 0.7, 9.5, 0], "pieza", 50, ["proteina", "hierro"], ["huevos", "blanquillo"]],
  ["Pechuga de pollo", "proteina", "🍗", [120, 22.5, 0, 2.6, 0], "kg", undefined, ["proteina"], ["pollo sin piel", "pechuga"]],
  ["Pollo", "proteina", "🍗", [165, 20, 0, 9, 0], "kg", undefined, ["proteina"], ["pierna de pollo", "muslo de pollo", "pollo entero"]],
  ["Carne molida de res", "proteina", "🥩", [254, 17, 0, 20, 0], "kg", undefined, ["proteina", "hierro", "grasa-saturada"], ["carne molida", "molida"]],
  ["Bistec de res", "proteina", "🥩", [158, 21, 0, 8, 0], "kg", undefined, ["proteina", "hierro"], ["bistec", "carne de res", "res", "arrachera"]],
  ["Lomo de cerdo", "proteina", "🥓", [143, 21, 0, 6, 0], "kg", undefined, ["proteina"], ["cerdo", "puerco", "carne de cerdo"]],
  ["Chuleta de cerdo", "proteina", "🥓", [231, 18, 0, 17, 0], "kg", undefined, ["proteina", "grasa-saturada"], ["chuleta"]],
  ["Chorizo", "proteina", "🌭", [455, 24, 2, 38, 0], "paquete", 250, ["embutido", "sodio", "grasa-saturada"], ["longaniza"]],
  ["Jamón", "procesado", "🥓", [145, 17, 2, 7, 0], "paquete", 250, ["embutido", "sodio"], ["jamon", "jamon de pierna"]],
  ["Jamón de pavo", "procesado", "🦃", [104, 17, 2, 3, 0], "paquete", 250, ["embutido", "sodio"], ["jamon de pavo", "pechuga de pavo"]],
  ["Salchicha", "procesado", "🌭", [290, 11, 3, 26, 0], "paquete", 500, ["embutido", "sodio", "grasa-saturada"], ["salchichas", "salchicha de pavo"]],
  ["Tocino", "procesado", "🥓", [541, 37, 1.4, 42, 0], "paquete", 250, ["embutido", "sodio", "grasa-saturada", "frito"]],
  ["Chicharrón", "procesado", "🥓", [544, 61, 0, 31, 0], "g", undefined, ["frito", "sodio", "grasa-saturada"], ["chicharron"]],
  ["Pescado blanco", "proteina", "🐟", [96, 20, 0, 1.7, 0], "kg", undefined, ["proteina", "marisco"], ["pescado", "tilapia", "mojarra", "filete de pescado"]],
  ["Atún en agua", "proteina", "🐟", [116, 26, 0, 1, 0], "paquete", 140, ["proteina", "marisco", "sodio"], ["atun", "lata de atun"]],
  ["Sardina en lata", "proteina", "🐟", [208, 25, 0, 11, 0], "paquete", 425, ["proteina", "marisco", "sodio", "visceras"], ["sardina"]],
  ["Camarón", "proteina", "🦐", [85, 20, 0, 0.5, 0], "kg", undefined, ["proteina", "marisco", "visceras"], ["camaron", "camarones"]],
  ["Salmón", "proteina", "🐟", [208, 20, 0, 13, 0], "kg", undefined, ["proteina", "marisco", "grasa-buena"], ["salmon"]],
  ["Hígado de res", "proteina", "🫀", [135, 20, 3.9, 3.6, 0], "kg", undefined, ["proteina", "visceras", "hierro"], ["higado"]],
  ["Tofu", "proteina", "⬜", [76, 8, 1.9, 4.8, 0.3], "paquete", 400, ["proteina"], ["soya", "soja"]],
  ["Soya texturizada", "leguminosa", "🫘", [330, 50, 30, 1, 18], "paquete", 330, ["proteina", "fibra"], ["carne de soya"]],
  // Lácteos
  ["Leche entera", "lacteo", "🥛", [61, 3.2, 4.8, 3.3, 0], "l", 1000, ["lacteo", "fodmap"], ["leche"]],
  ["Leche deslactosada", "lacteo", "🥛", [46, 3.3, 4.9, 1.5, 0], "l", 1000, ["lacteo"], ["leche light", "leche descremada"]],
  ["Yogur natural", "lacteo", "🥣", [61, 3.5, 4.7, 3.3, 0], "l", 1000, ["lacteo", "proteina"], ["yogurt natural", "yogur", "yogurt"]],
  ["Yogur griego", "lacteo", "🥣", [59, 10, 3.6, 0.4, 0], "paquete", 900, ["lacteo", "proteina"], ["yogurt griego"]],
  ["Queso panela", "lacteo", "🧀", [230, 19, 3, 16, 0], "paquete", 400, ["lacteo", "proteina"], ["panela"]],
  ["Queso fresco", "lacteo", "🧀", [264, 18, 3, 20, 0], "paquete", 400, ["lacteo", "sodio"]],
  ["Queso Oaxaca", "lacteo", "🧀", [300, 22, 2.5, 22, 0], "paquete", 400, ["lacteo", "grasa-saturada"], ["quesillo", "queso oaxaca"]],
  ["Queso manchego", "lacteo", "🧀", [380, 25, 1, 31, 0], "paquete", 400, ["lacteo", "grasa-saturada", "sodio"], ["queso amarillo"]],
  ["Queso cotija", "lacteo", "🧀", [366, 20, 3, 30, 0], "paquete", 250, ["lacteo", "sodio", "grasa-saturada"], ["queso anejo", "cotija"]],
  ["Crema", "lacteo", "🥛", [300, 2.4, 3, 31, 0], "ml", 450, ["lacteo", "grasa-saturada"], ["crema acida"]],
  ["Mantequilla", "grasa", "🧈", [717, 0.9, 0.1, 81, 0], "paquete", 90, ["lacteo", "grasa-saturada"], ["margarina"]],
  ["Requesón", "lacteo", "🥣", [120, 11, 3.5, 6, 0], "paquete", 250, ["lacteo", "proteina"], ["requeson"]],
  // Cereales y tubérculos
  ["Tortilla de maíz", "cereal", "🫓", [218, 5.7, 44.6, 2.9, 6.3], "kg", 30, ["fibra"], ["tortilla", "tortillas"]],
  ["Tortilla de harina", "cereal", "🫓", [312, 8.3, 51, 7.9, 2.4], "paquete", 45, ["refinado"]],
  ["Arroz blanco", "cereal", "🍚", [360, 6.6, 79, 0.6, 1.3], "kg", undefined, ["refinado"], ["arroz"]],
  ["Arroz integral", "cereal", "🍚", [362, 7.5, 76, 2.7, 3.4], "kg", undefined, ["fibra"]],
  ["Avena", "cereal", "🌾", [389, 16.9, 66, 6.9, 10.6], "kg", undefined, ["fibra"], ["hojuelas de avena"]],
  ["Pan de caja", "cereal", "🍞", [265, 9, 49, 3.2, 2.7], "paquete", 680, ["refinado", "sodio"], ["pan blanco", "pan", "pan bimbo"]],
  ["Pan integral", "cereal", "🍞", [247, 13, 41, 3.4, 7], "paquete", 680, ["fibra"]],
  ["Bolillo", "cereal", "🥖", [280, 9, 56, 2, 2.5], "pieza", 70, ["refinado"], ["telera", "birote"]],
  ["Pan dulce", "dulce", "🥐", [400, 7, 60, 15, 1.5], "pieza", 80, ["azucar", "refinado", "grasa-saturada"], ["concha", "dona", "cuernito"]],
  ["Pasta", "cereal", "🍝", [371, 13, 75, 1.5, 3.2], "paquete", 200, ["refinado"], ["sopa de pasta", "espagueti", "fideo", "macarron", "codito"]],
  ["Galletas", "dulce", "🍪", [450, 6, 70, 16, 2], "paquete", 170, ["azucar", "refinado"], ["galleta", "galletas maria"]],
  ["Cereal de caja", "dulce", "🥣", [380, 6, 87, 2, 3], "paquete", 500, ["azucar", "refinado"], ["cereal", "cereal azucarado", "zucaritas"]],
  ["Granola", "cereal", "🥣", [471, 10, 64, 20, 7], "paquete", 400, ["azucar", "fibra"]],
  ["Tostadas", "cereal", "🫓", [450, 7, 65, 18, 6], "paquete", 12, ["frito"], ["tostada"]],
  ["Totopos", "procesado", "🌮", [489, 7, 63, 23, 5], "paquete", 250, ["frito", "sodio"], ["nachos"]],
  ["Harina de trigo", "cereal", "🌾", [364, 10, 76, 1, 2.7], "kg", undefined, ["refinado"], ["harina"]],
  ["Harina de maíz", "cereal", "🌽", [365, 9, 76, 3.8, 7.3], "kg", undefined, ["fibra"], ["maseca", "masa"]],
  ["Amaranto", "cereal", "🌾", [371, 13.6, 65, 7, 6.7], "paquete", 250, ["fibra", "hierro"], ["alegria"]],
  ["Quinoa", "cereal", "🌾", [368, 14, 64, 6, 7], "paquete", 500, ["fibra", "proteina"]],
  // Leguminosas (secas)
  ["Frijol negro", "leguminosa", "🫘", [341, 21.6, 62, 1.4, 15.5], "kg", undefined, ["fibra", "hierro", "fodmap"], ["frijol", "frijoles"]],
  ["Frijol pinto", "leguminosa", "🫘", [347, 21, 63, 1.2, 15.5], "kg", undefined, ["fibra", "hierro", "fodmap"], ["frijol bayo", "frijol peruano"]],
  ["Lenteja", "leguminosa", "🫘", [352, 24.6, 63, 1.1, 10.7], "kg", undefined, ["fibra", "hierro", "fodmap"], ["lentejas"]],
  ["Garbanzo", "leguminosa", "🫘", [364, 19, 61, 6, 17], "kg", undefined, ["fibra", "fodmap"]],
  ["Haba", "leguminosa", "🫘", [341, 26, 58, 1.5, 25], "kg", undefined, ["fibra", "hierro"], ["habas"]],
  // Grasas y semillas
  ["Aceite vegetal", "grasa", "🫗", [884, 0, 0, 100, 0], "l", 1000, [], ["aceite", "aceite de canola", "aceite de maiz"]],
  ["Aceite de oliva", "grasa", "🫒", [884, 0, 0, 100, 0], "ml", 500, ["grasa-buena"]],
  ["Manteca", "grasa", "🧈", [900, 0, 0, 100, 0], "kg", undefined, ["grasa-saturada"], ["manteca de cerdo"]],
  ["Cacahuate", "grasa", "🥜", [567, 25.8, 16, 49, 8.5], "g", undefined, ["grasa-buena", "proteina"], ["cacahuates", "mani"]],
  ["Nuez", "grasa", "🌰", [654, 15, 14, 65, 6.7], "g", undefined, ["grasa-buena"], ["nueces"]],
  ["Almendra", "grasa", "🌰", [579, 21, 22, 50, 12.5], "g", undefined, ["grasa-buena", "fibra"], ["almendras"]],
  ["Chía", "grasa", "⚫", [486, 17, 42, 31, 34], "g", undefined, ["fibra", "grasa-buena"], ["chia"]],
  ["Pepita", "grasa", "🎃", [559, 30, 10.7, 49, 6], "g", undefined, ["hierro", "grasa-buena"], ["pepitas", "semilla de calabaza"]],
  ["Crema de cacahuate", "grasa", "🥜", [588, 25, 20, 50, 6], "paquete", 340, ["grasa-buena"], ["mantequilla de cacahuate"]],
  // Bebidas, dulces y procesados
  ["Agua mineral", "bebida", "💧", [0, 0, 0, 0, 0], "l", 1000, [], ["agua", "agua natural"]],
  ["Refresco", "bebida", "🥤", [42, 0, 10.6, 0, 0], "l", 600, ["azucar"], ["coca", "soda", "refresco de cola"]],
  ["Jugo de naranja", "bebida", "🧃", [45, 0.7, 10.4, 0.2, 0.2], "l", 1000, ["azucar", "acido"], ["jugo", "jugo de fruta", "nectar"]],
  ["Café", "bebida", "☕", [2, 0.3, 0, 0, 0], "paquete", 200, ["cafeina", "acido"], ["cafe", "cafe soluble"]],
  ["Té", "bebida", "🍵", [1, 0, 0.3, 0, 0], "paquete", 25, ["cafeina"], ["te", "te verde"]],
  ["Cerveza", "bebida", "🍺", [43, 0.5, 3.6, 0, 0], "l", 355, ["alcohol"]],
  ["Azúcar", "dulce", "🍬", [387, 0, 100, 0, 0], "kg", undefined, ["azucar"], ["azucar", "azucar morena", "azucar estandar"]],
  ["Miel", "dulce", "🍯", [304, 0.3, 82, 0, 0.2], "ml", 500, ["azucar", "fodmap"], ["miel de abeja"]],
  ["Piloncillo", "dulce", "🟤", [380, 0.3, 95, 0, 0], "pieza", 250, ["azucar"]],
  ["Mermelada", "dulce", "🍓", [278, 0.4, 69, 0.1, 1], "paquete", 370, ["azucar"]],
  ["Chocolate de mesa", "dulce", "🍫", [480, 4, 70, 20, 4], "paquete", 540, ["azucar", "cafeina"], ["chocolate", "chocolate abuelita"]],
  ["Leche condensada", "dulce", "🥫", [321, 7.9, 54, 8.7, 0], "paquete", 387, ["azucar", "lacteo"]],
  ["Papas fritas", "procesado", "🍟", [536, 7, 53, 35, 4.8], "paquete", 45, ["frito", "sodio"], ["papitas", "sabritas"]],
  ["Sopa instantánea", "procesado", "🍜", [440, 9, 60, 18, 3], "pieza", 64, ["sodio", "frito"], ["maruchan", "sopa instantanea"]],
  ["Consomé en polvo", "condimento", "🧂", [200, 10, 30, 5, 0], "paquete", 100, ["sodio"], ["consome", "caldo de pollo en polvo", "knorr"]],
  ["Salsa de soya", "condimento", "🥢", [53, 8, 5, 0.6, 0.8], "ml", 150, ["sodio"]],
  ["Mayonesa", "grasa", "🥚", [680, 1, 0.6, 75, 0], "paquete", 390, ["grasa-saturada"], ["mayo"]],
  ["Catsup", "condimento", "🍅", [101, 1, 27, 0.1, 0.3], "paquete", 370, ["azucar", "sodio"], ["ketchup"]],
  ["Salsa picante", "condimento", "🌶️", [20, 1, 3, 0.5, 1], "ml", 370, ["picante", "sodio"], ["salsa valentina", "salsa botanera"]],
  ["Mole en pasta", "condimento", "🍫", [480, 10, 40, 32, 10], "paquete", 235, ["picante", "grasa-saturada"], ["mole"]],
  ["Sal yodada", "condimento", "🧂", [0, 0, 0, 0, 0], "kg", undefined, ["sodio"], ["sal"]],
  ["Agua de jamaica sin azúcar", "bebida", "🌺", [2, 0, 0.5, 0, 0], "l", 1000, [], ["jamaica", "flor de jamaica"]],
];

export const FOODS: Food[] = ROWS.map(([name, category, emoji, [kcal, protein_g, carbs_g, fat_g, fiber_g], unit, pieceG, tags = [], aliases = []]) => ({
  name,
  key: normalizeName(name),
  aliases: aliases.map(normalizeName),
  category,
  emoji,
  per100: { kcal, protein_g, carbs_g, fat_g, fiber_g },
  unit,
  ...(pieceG === undefined ? {} : { pieceG }),
  tags,
}));

export const CATEGORY_LABEL: Record<FoodCategory, string> = {
  verdura: "Verdura",
  fruta: "Fruta",
  proteina: "Proteína",
  lacteo: "Lácteo",
  cereal: "Cereal",
  leguminosa: "Leguminosa",
  grasa: "Grasa y semillas",
  bebida: "Bebida",
  dulce: "Dulce",
  procesado: "Procesado",
  condimento: "Condimento",
};

function score(food: Food, query: string): number {
  const names = [food.key, ...food.aliases];
  let best = 0;
  for (const name of names) {
    const alias = name !== food.key;
    if (name === query) best = Math.max(best, alias ? 95 : 100);
    else if (name.startsWith(query)) best = Math.max(best, alias ? 75 : 85);
    else if (name.split(" ").some((word) => word.startsWith(query))) best = Math.max(best, alias ? 55 : 65);
    else if (name.includes(query)) best = Math.max(best, 40);
    else if (query.includes(name) && name.length >= 3) best = Math.max(best, 35);
  }
  return best;
}

/** Busca alimentos del catálogo por nombre o sinónimo (sin acentos ni plurales). */
export function searchFoods(raw: string, limit = 6): Food[] {
  const query = normalizeName(raw);
  if (query.length < 2) {
    return [];
  }
  return FOODS.map((food) => ({ food, score: score(food, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
    .slice(0, limit)
    .map((entry) => entry.food);
}

/** El alimento del catálogo que mejor corresponde a un nombre (exacto, sinónimo o contenido). */
export function findFood(raw: string): Food | null {
  const query = normalizeName(raw);
  if (query === "") {
    return null;
  }
  const [best] = FOODS.map((food) => ({ food, score: score(food, query) }))
    .filter((entry) => entry.score >= 35)
    .sort((a, b) => b.score - a.score);
  return best?.food ?? null;
}

/** Gramos que representa una cantidad en cierta unidad; null si no se sabe (p. ej. paquete sin peso). */
export function toGrams(quantity: number, unit: Unit, pieceG?: number): number | null {
  switch (unit) {
    case "g":
    case "ml":
      return quantity;
    case "kg":
    case "l":
      return quantity * 1000;
    case "pieza":
    case "paquete":
      return pieceG === undefined ? null : quantity * pieceG;
  }
}

/** Nutrición de una cantidad concreta a partir de los valores por 100 g. */
export function scaleNutrition(per100: Nutrition, grams: number): Nutrition {
  const factor = grams / 100;
  return {
    kcal: Math.round(per100.kcal * factor),
    protein_g: Math.round(per100.protein_g * factor * 10) / 10,
    carbs_g: Math.round(per100.carbs_g * factor * 10) / 10,
    fat_g: Math.round(per100.fat_g * factor * 10) / 10,
    fiber_g: Math.round(per100.fiber_g * factor * 10) / 10,
  };
}
