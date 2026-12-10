import { n, type SampleMenu } from "./types";

// Cantidades por persona y nutrición aproximada por porción (tablas de composición de alimentos).

const economico: SampleMenu = {
  id: "economico",
  title: "Económico mexicano",
  description: "Cocina casera de todos los días con frijol, arroz, huevo, tortilla y verduras de temporada.",
  desayuno: [
    { name: "Huevos a la mexicana con frijoles", ingredients: [["Huevo", 2, "pieza"], ["Jitomate", 80, "g"], ["Cebolla", 30, "g"], ["Chile serrano", 5, "g"], ["Frijol", 60, "g"], ["Tortilla", 90, "g"], ["Aceite", 10, "ml"]], nutrition: n(520, 24, 58, 21, 12) },
    { name: "Avena con plátano y canela", ingredients: [["Avena", 60, "g"], ["Leche", 250, "ml"], ["Plátano", 120, "g"]], nutrition: n(400, 15, 68, 9, 7) },
    { name: "Chilaquiles verdes con huevo", ingredients: [["Tortilla", 100, "g"], ["Tomate verde", 120, "g"], ["Chile serrano", 5, "g"], ["Huevo", 1, "pieza"], ["Crema", 20, "ml"], ["Cebolla", 20, "g"], ["Aceite", 15, "ml"]], nutrition: n(560, 17, 62, 27, 8) },
    { name: "Molletes con pico de gallo", ingredients: [["Bolillo", 1, "pieza"], ["Frijol", 70, "g"], ["Queso panela", 40, "g"], ["Jitomate", 60, "g"], ["Cebolla", 20, "g"]], nutrition: n(520, 24, 70, 15, 11) },
    { name: "Huevo revuelto con nopales", ingredients: [["Huevo", 2, "pieza"], ["Nopal", 100, "g"], ["Jitomate", 50, "g"], ["Tortilla", 90, "g"], ["Aceite", 10, "ml"]], nutrition: n(440, 19, 45, 20, 8) },
  ],
  comida: [
    { name: "Arroz con pollo y verduras", ingredients: [["Pierna de pollo", 150, "g"], ["Arroz", 70, "g"], ["Zanahoria", 50, "g"], ["Calabacita", 60, "g"], ["Jitomate", 60, "g"], ["Cebolla", 20, "g"], ["Aceite", 10, "ml"]], nutrition: n(610, 35, 62, 23, 5) },
    { name: "Sopa de lentejas con tortillas", ingredients: [["Lenteja", 80, "g"], ["Zanahoria", 50, "g"], ["Jitomate", 80, "g"], ["Cebolla", 30, "g"], ["Tortilla", 90, "g"]], nutrition: n(560, 25, 98, 5, 19) },
    { name: "Tinga de pollo en tostadas", ingredients: [["Pechuga de pollo", 120, "g"], ["Jitomate", 120, "g"], ["Cebolla", 60, "g"], ["Tostada", 60, "g"], ["Lechuga", 40, "g"], ["Crema", 15, "ml"]], nutrition: n(560, 36, 48, 24, 6) },
    { name: "Picadillo con papa y arroz", ingredients: [["Carne molida", 100, "g"], ["Papa", 120, "g"], ["Zanahoria", 50, "g"], ["Jitomate", 80, "g"], ["Arroz", 60, "g"]], nutrition: n(640, 29, 72, 25, 6) },
    { name: "Calabacitas a la mexicana con frijoles", ingredients: [["Calabacita", 200, "g"], ["Jitomate", 80, "g"], ["Cebolla", 30, "g"], ["Queso panela", 50, "g"], ["Frijol", 70, "g"], ["Tortilla", 90, "g"]], nutrition: n(590, 29, 77, 17, 19) },
  ],
  cena: [
    { name: "Quesadillas de papa", ingredients: [["Tortilla", 90, "g"], ["Papa", 100, "g"], ["Queso panela", 40, "g"], ["Jitomate", 50, "g"]], nutrition: n(450, 17, 62, 13, 6) },
    { name: "Sopa de fideo con frijoles", ingredients: [["Pasta", 50, "g"], ["Jitomate", 80, "g"], ["Cebolla", 20, "g"], ["Frijol", 60, "g"]], nutrition: n(380, 15, 70, 4, 10) },
    { name: "Enfrijoladas", ingredients: [["Tortilla", 90, "g"], ["Frijol", 80, "g"], ["Queso panela", 30, "g"], ["Crema", 15, "ml"], ["Cebolla", 20, "g"]], nutrition: n(520, 23, 75, 13, 16) },
    { name: "Tostadas de atún", ingredients: [["Atún", 0.7, "pieza"], ["Tostada", 50, "g"], ["Jitomate", 60, "g"], ["Cebolla", 20, "g"], ["Lechuga", 40, "g"], ["Aguacate", 50, "g"]], nutrition: n(430, 28, 35, 19, 8) },
    { name: "Tacos de frijol con nopales", ingredients: [["Tortilla", 90, "g"], ["Frijol", 70, "g"], ["Nopal", 100, "g"], ["Cebolla", 20, "g"], ["Queso panela", 30, "g"]], nutrition: n(440, 20, 70, 9, 17) },
  ],
};

const vegetariano: SampleMenu = {
  id: "vegetariano",
  title: "Vegetariano",
  description: "Sin carne ni pescado: leguminosas, huevo, lácteos y muchas verduras para llegar a la fibra.",
  desayuno: [
    { name: "Yogur con granola y plátano", ingredients: [["Yogur", 200, "ml"], ["Granola", 50, "g"], ["Plátano", 100, "g"]], nutrition: n(420, 14, 66, 11, 6) },
    { name: "Huevos rancheros", ingredients: [["Huevo", 2, "pieza"], ["Tortilla", 60, "g"], ["Jitomate", 100, "g"], ["Chile serrano", 5, "g"], ["Frijol", 60, "g"], ["Aceite", 10, "ml"]], nutrition: n(500, 24, 50, 22, 11) },
    { name: "Avena con manzana y nuez", ingredients: [["Avena", 60, "g"], ["Leche", 250, "ml"], ["Manzana", 120, "g"], ["Nuez", 15, "g"]], nutrition: n(470, 16, 70, 15, 9) },
    { name: "Pan integral con aguacate y huevo", ingredients: [["Pan integral", 70, "g"], ["Aguacate", 70, "g"], ["Huevo", 1, "pieza"], ["Jitomate", 50, "g"]], nutrition: n(430, 16, 37, 25, 10) },
    { name: "Licuado de plátano, avena y cacahuate", ingredients: [["Leche", 250, "ml"], ["Plátano", 120, "g"], ["Avena", 30, "g"], ["Crema de cacahuate", 20, "g"]], nutrition: n(490, 18, 68, 17, 6) },
  ],
  comida: [
    { name: "Chiles rellenos de queso con arroz", ingredients: [["Chile poblano", 150, "g"], ["Queso panela", 70, "g"], ["Huevo", 1, "pieza"], ["Jitomate", 100, "g"], ["Arroz", 60, "g"], ["Aceite", 15, "ml"]], nutrition: n(640, 30, 60, 30, 6) },
    { name: "Tacos de champiñones con frijoles", ingredients: [["Champiñón", 150, "g"], ["Cebolla", 40, "g"], ["Tortilla", 90, "g"], ["Frijol", 70, "g"], ["Aguacate", 40, "g"]], nutrition: n(560, 23, 81, 15, 20) },
    { name: "Pasta con verduras y queso", ingredients: [["Pasta", 90, "g"], ["Calabacita", 100, "g"], ["Brócoli", 80, "g"], ["Jitomate", 100, "g"], ["Queso panela", 40, "g"], ["Aceite", 10, "ml"]], nutrition: n(620, 27, 86, 18, 9) },
    { name: "Garbanzos con espinaca y arroz", ingredients: [["Garbanzo", 80, "g"], ["Espinaca", 100, "g"], ["Jitomate", 80, "g"], ["Cebolla", 30, "g"], ["Arroz", 60, "g"]], nutrition: n(590, 24, 101, 8, 18) },
    { name: "Lentejas con verduras", ingredients: [["Lenteja", 80, "g"], ["Zanahoria", 50, "g"], ["Calabacita", 80, "g"], ["Jitomate", 80, "g"], ["Tortilla", 60, "g"]], nutrition: n(520, 26, 90, 4, 20) },
  ],
  cena: [
    { name: "Quesadillas de flor de calabaza", ingredients: [["Tortilla", 90, "g"], ["Flor de calabaza", 60, "g"], ["Queso panela", 50, "g"], ["Cebolla", 20, "g"]], nutrition: n(450, 23, 53, 16, 7) },
    { name: "Sopa de tortilla", ingredients: [["Tortilla", 60, "g"], ["Jitomate", 120, "g"], ["Aguacate", 40, "g"], ["Queso panela", 30, "g"], ["Crema", 15, "ml"], ["Aceite", 10, "ml"]], nutrition: n(460, 15, 45, 26, 8) },
    { name: "Ensalada de nopales con frijoles", ingredients: [["Nopal", 150, "g"], ["Jitomate", 80, "g"], ["Cebolla", 30, "g"], ["Queso panela", 40, "g"], ["Tostada", 40, "g"], ["Frijol", 60, "g"]], nutrition: n(430, 23, 55, 13, 17) },
    { name: "Tacos de papa con rajas", ingredients: [["Tortilla", 90, "g"], ["Papa", 120, "g"], ["Chile poblano", 60, "g"], ["Cebolla", 30, "g"], ["Crema", 15, "ml"]], nutrition: n(470, 12, 80, 11, 9) },
    { name: "Molletes integrales", ingredients: [["Pan integral", 70, "g"], ["Frijol", 70, "g"], ["Queso panela", 40, "g"], ["Jitomate", 60, "g"]], nutrition: n(470, 26, 62, 13, 13) },
  ],
};

const proteina: SampleMenu = {
  id: "alto-en-proteina",
  title: "Alto en proteína",
  description: "Más pollo, res, pescado, huevo y lácteos: más de 110 g de proteína al día por persona.",
  desayuno: [
    { name: "Omelette de espinaca y queso", ingredients: [["Huevo", 3, "pieza"], ["Espinaca", 50, "g"], ["Queso panela", 40, "g"], ["Pan integral", 35, "g"]], nutrition: n(480, 35, 20, 28, 4) },
    { name: "Yogur griego con avena y nuez", ingredients: [["Yogur griego", 200, "ml"], ["Avena", 40, "g"], ["Plátano", 100, "g"], ["Nuez", 10, "g"]], nutrition: n(460, 26, 64, 12, 6) },
    { name: "Huevos con jamón de pavo y frijoles", ingredients: [["Huevo", 2, "pieza"], ["Jamón de pavo", 50, "g"], ["Frijol", 60, "g"], ["Tortilla", 60, "g"]], nutrition: n(520, 35, 46, 21, 10) },
    { name: "Hotcakes de avena con requesón", ingredients: [["Avena", 60, "g"], ["Huevo", 2, "pieza"], ["Plátano", 80, "g"], ["Requesón", 60, "g"]], nutrition: n(530, 30, 60, 18, 7) },
    { name: "Chilaquiles verdes con pollo", ingredients: [["Tortilla", 80, "g"], ["Tomate verde", 120, "g"], ["Pechuga de pollo", 100, "g"], ["Queso panela", 30, "g"], ["Crema", 15, "ml"], ["Aceite", 10, "ml"]], nutrition: n(600, 40, 50, 26, 7) },
  ],
  comida: [
    { name: "Pechuga asada con arroz y ensalada", ingredients: [["Pechuga de pollo", 180, "g"], ["Arroz", 70, "g"], ["Lechuga", 60, "g"], ["Jitomate", 60, "g"], ["Pepino", 60, "g"], ["Aceite", 10, "ml"]], nutrition: n(620, 50, 60, 17, 4) },
    { name: "Bistec a la mexicana con frijoles", ingredients: [["Bistec", 160, "g"], ["Jitomate", 100, "g"], ["Cebolla", 40, "g"], ["Chile serrano", 5, "g"], ["Frijol", 70, "g"], ["Tortilla", 60, "g"]], nutrition: n(680, 49, 58, 26, 13) },
    { name: "Pescado al ajillo con verduras", ingredients: [["Filete de tilapia", 180, "g"], ["Ajo", 5, "g"], ["Calabacita", 100, "g"], ["Zanahoria", 60, "g"], ["Arroz", 60, "g"], ["Aceite", 15, "ml"]], nutrition: n(560, 42, 55, 18, 5) },
    { name: "Albóndigas en caldillo de jitomate", ingredients: [["Carne molida", 140, "g"], ["Arroz", 50, "g"], ["Jitomate", 150, "g"], ["Calabacita", 80, "g"], ["Cebolla", 30, "g"]], nutrition: n(620, 36, 48, 30, 5) },
    { name: "Tinga de pollo con frijoles", ingredients: [["Pechuga de pollo", 160, "g"], ["Jitomate", 120, "g"], ["Cebolla", 60, "g"], ["Tostada", 50, "g"], ["Frijol", 60, "g"]], nutrition: n(640, 51, 64, 18, 13) },
  ],
  cena: [
    { name: "Tacos de pollo con nopales", ingredients: [["Pechuga de pollo", 120, "g"], ["Nopal", 100, "g"], ["Tortilla", 60, "g"], ["Cebolla", 20, "g"], ["Aguacate", 40, "g"]], nutrition: n(470, 38, 38, 18, 9) },
    { name: "Ensalada de atún con garbanzo", ingredients: [["Atún", 1, "pieza"], ["Garbanzo", 60, "g"], ["Jitomate", 80, "g"], ["Pepino", 80, "g"], ["Lechuga", 60, "g"], ["Limón", 30, "g"]], nutrition: n(450, 38, 50, 9, 13) },
    { name: "Quesadillas de requesón y espinaca", ingredients: [["Tortilla", 60, "g"], ["Requesón", 80, "g"], ["Espinaca", 60, "g"], ["Queso panela", 30, "g"]], nutrition: n(410, 25, 40, 16, 6) },
    { name: "Caldo de pollo con verduras", ingredients: [["Pierna de pollo", 180, "g"], ["Zanahoria", 60, "g"], ["Calabacita", 80, "g"], ["Chayote", 80, "g"], ["Arroz", 30, "g"]], nutrition: n(470, 38, 35, 19, 5) },
    { name: "Tostadas de pollo con frijol", ingredients: [["Pechuga de pollo", 100, "g"], ["Tostada", 50, "g"], ["Frijol", 50, "g"], ["Lechuga", 40, "g"], ["Crema", 15, "ml"]], nutrition: n(500, 37, 50, 16, 9) },
  ],
};

const digestion: SampleMenu = {
  id: "digestion-ligera",
  title: "Digestión ligera",
  description: "Para colitis, gastritis o reflujo: sin ajo, cebolla, picante ni azúcar añadida; guisos cocidos y porciones moderadas.",
  desayuno: [
    { name: "Avena con leche deslactosada, fresas y chía", ingredients: [["Avena", 60, "g"], ["Leche deslactosada", 250, "ml"], ["Fresa", 100, "g"], ["Chía", 10, "g"]], nutrition: n(430, 18, 60, 12, 11) },
    { name: "Huevo revuelto con espinaca y tortilla", ingredients: [["Huevo", 2, "pieza"], ["Espinaca", 80, "g"], ["Tortilla", 60, "g"], ["Aceite", 5, "ml"]], nutrition: n(380, 19, 33, 18, 6) },
    { name: "Yogur deslactosado con plátano, avena y chía", ingredients: [["Yogur deslactosado", 200, "ml"], ["Plátano", 100, "g"], ["Avena", 30, "g"], ["Chía", 10, "g"]], nutrition: n(400, 15, 58, 11, 9) },
    { name: "Quesadillas de panela con calabacita", ingredients: [["Tortilla", 60, "g"], ["Queso panela", 60, "g"], ["Calabacita", 100, "g"]], nutrition: n(380, 22, 37, 16, 6) },
    { name: "Huevo con papa y zanahoria", ingredients: [["Huevo", 2, "pieza"], ["Papa", 120, "g"], ["Zanahoria", 60, "g"], ["Aceite", 5, "ml"]], nutrition: n(350, 16, 28, 18, 5) },
  ],
  comida: [
    { name: "Pollo con arroz y verduras al vapor", ingredients: [["Pechuga de pollo", 140, "g"], ["Arroz", 60, "g"], ["Zanahoria", 80, "g"], ["Calabacita", 80, "g"], ["Aceite", 5, "ml"]], nutrition: n(480, 40, 56, 9, 5) },
    { name: "Pescado a la plancha con papa y ejotes", ingredients: [["Filete de tilapia", 160, "g"], ["Papa", 150, "g"], ["Ejote", 120, "g"], ["Aceite", 10, "ml"]], nutrition: n(450, 40, 40, 13, 7) },
    { name: "Caldo de pollo con verduras", ingredients: [["Pierna de pollo", 160, "g"], ["Zanahoria", 60, "g"], ["Calabacita", 80, "g"], ["Chayote", 80, "g"], ["Espinaca", 50, "g"], ["Arroz", 40, "g"]], nutrition: n(470, 35, 40, 18, 6) },
    { name: "Lentejas con arroz y espinaca", ingredients: [["Lenteja", 40, "g"], ["Arroz", 40, "g"], ["Zanahoria", 60, "g"], ["Espinaca", 80, "g"], ["Jitomate", 50, "g"], ["Queso panela", 30, "g"]], nutrition: n(400, 22, 58, 7, 11) },
    { name: "Tacos de pollo con calabacita y aguacate", ingredients: [["Pechuga de pollo", 120, "g"], ["Tortilla", 60, "g"], ["Calabacita", 100, "g"], ["Aguacate", 30, "g"]], nutrition: n(440, 35, 37, 16, 8) },
  ],
  cena: [
    { name: "Sopa de verduras con huevo", ingredients: [["Zanahoria", 60, "g"], ["Calabacita", 100, "g"], ["Chayote", 80, "g"], ["Arroz", 30, "g"], ["Huevo", 1, "pieza"], ["Espinaca", 50, "g"]], nutrition: n(290, 12, 38, 8, 6) },
    { name: "Tostadas de pollo con pepino y panela", ingredients: [["Pechuga de pollo", 90, "g"], ["Tostada", 40, "g"], ["Lechuga", 40, "g"], ["Pepino", 60, "g"], ["Queso panela", 30, "g"]], nutrition: n(390, 32, 31, 14, 4) },
    { name: "Papa rellena de queso y espinaca", ingredients: [["Papa", 200, "g"], ["Queso panela", 50, "g"], ["Espinaca", 80, "g"]], nutrition: n(350, 19, 42, 11, 7) },
    { name: "Huevos a la plancha con ejotes y tortilla", ingredients: [["Huevo", 2, "pieza"], ["Ejote", 120, "g"], ["Tortilla", 60, "g"]], nutrition: n(360, 17, 38, 12, 8) },
    { name: "Arroz con verduras y pollo deshebrado", ingredients: [["Pechuga de pollo", 100, "g"], ["Arroz", 50, "g"], ["Zanahoria", 60, "g"], ["Calabacita", 80, "g"]], nutrition: n(370, 30, 46, 5, 4) },
  ],
};

export const SAMPLE_MENUS: readonly SampleMenu[] = [economico, vegetariano, proteina, digestion];

export function findSampleMenu(id: string): SampleMenu | undefined {
  return SAMPLE_MENUS.find((menu) => menu.id === id);
}
