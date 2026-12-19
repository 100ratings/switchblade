/**
 * @file cars.js * @purpose Theme data: cars (grid content definition).
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None.
 *
 * Sprite layout: 50 items split across two 5x5 sheets (cars1.webp + cars2.webp).
 * Items are read row-by-row, image 1 first, then image 2.
 */
export const carsTheme = {
        sources: [
          { src: "assets/images/cars1.webp", cols: 5, rows: 5 },
          { src: "assets/images/cars2.webp", cols: 5, rows: 5 },
        ],
        gridCols: 4,
        gridRows: 5,
        items: [
          "Mercedes-Benz",
          "BMW",
          "Toyota",
          "Volkswagen",
          "Ford",
          "Honda",
          "Audi",
          "Nissan",
          "Chevrolet",
          "Hyundai",
          "Subaru",
          "Lexus",
          "Kia",
          "Mazda",
          "Volvo",
          "Peugeot",
          "Mitsubishi",
          "Suzuki",
          "Jeep",
          "Renault",
          "Cadillac",
          "Chrysler",
          "Buick",
          "Lincoln",
          "Ram",
          "Porsche",
          "Ferrari",
          "Lamborghini",
          "Aston Martin",
          "McLaren",
          "Jaguar",
          "Land Rover",
          "Maserati",
          "Alfa Romeo",
          "Bugatti",
          "Lotus",
          "Bentley",
          "Rolls-Royce",
          "Dodge",
          "Tesla",
          "Genesis",
          "Infiniti",
          "Acura",
          "Fiat",
          "Opel",
          "\u0160koda",
          "SEAT",
          "Mini",
          "Abarth",
          "Alpine",
        ],
        peekQuintaSource: "item_caption",
      };
