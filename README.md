# Бемоль · 3D

Интерактивная 3D-модель кофейни-павильона «Бемоль» в Покровском парке.

**Открыть:** https://fsgz-max.github.io/bemol-3d/ — ссылку можно пересылать в Telegram, на iPhone и Android открывается сразу.

## Управление
**Облёт** (по умолчанию): 1 палец / мышь — вращать, 2 пальца / колесо — приблизить, 2 пальца / правая кнопка — сдвинуть, двойной тап — приблизиться к точке, тап по предмету — описание, по двери — открыть.

**Прогулка — от первого лица, как в играх:**
- ПК: клик по сцене — мышь управляет взглядом; **WASD** — идти, **Shift** — бег, **пробел** — прыжок, **C** — присесть, **E** — открыть/закрыть дверь, **Esc** — отпустить мышь.
- Телефон (Android, iPhone): левый большой палец — джойстик (наклонить до упора — бег), правый — смотреть, тап по полу — пройти туда, по двери — открыть. Удобнее горизонтально.
- Двери открываются сами, когда подходишь.

Мини-план — быстрый переход, ползунок ☀/☾ — время суток, ▶ — экскурсия, ⤴ — ссылка на текущий вид.
Клавиши: 1–7 — виды, N — день/вечер, T — экскурсия, R — вернуть вид, O/P — облёт/прогулка, Esc — общий вид.

## Как устроено
- `src/` — исходники: сцена по планировке 006-П-АР (`model.js`), материалы, управление, интерфейс.
- `assets/` — подготовленные текстуры (WebP) и модели (GLB) из библиотеки Poly Haven, лицензия **CC0**.
- `npm run build` — сборка: `docs/` для GitHub Pages (страница + ассеты отдельными файлами) и автономный `bemol-3d.html` (всё внутри).
- `npm run bake` — экспорт сцены → запекание света в Blender (Cycles, день и вечер, атлас 3072²) → сборка. Нужен Blender 5 (проверено на 5.3).
  После изменения геометрии в `src/model.js` свет нужно перезапечь, иначе страница сама включит обычное освещение.
- `tools/prep_assets.py` — подготовка ассетов: упрощение моделей, развёртка под запекание, сжатие текстур.

## Оптимизация
~1700 объектов объединяются в ~120 пакетов по материалам: ~100 вызовов отрисовки на кадр.
Свет, тени и отражённый свет здания запечены в две текстуры (день/вечер), смешиваются в шейдере;
в реальном времени — только солнце и фонари парка. Кадр перерисовывается только при движении.
На телефоне — уменьшенные текстуры (512²) и карты света (2048²).

Стулья, банкетка, кофемашина, деревья парка, скамейки, лаванда и мята в кадках построены в коде (`src/model.js`):
гнутые трубки, мягкие подушки, листва из карточек с прозрачностью — дёшево для телефона и в стиле проекта.

## Источники (CC0, Poly Haven)
Текстуры:
- [beige_wall_001](https://polyhaven.com/a/beige_wall_001)
- [dark_wooden_planks](https://polyhaven.com/a/dark_wooden_planks)
- [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet)
- [japanese_cedar_planks](https://polyhaven.com/a/japanese_cedar_planks)
- [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles)
- [leafy_grass](https://polyhaven.com/a/leafy_grass)
- [long_white_tiles](https://polyhaven.com/a/long_white_tiles)
- [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone)
- [rectangular_paving](https://polyhaven.com/a/rectangular_paving)
- [rough_linen](https://polyhaven.com/a/rough_linen)
- [sapele_veneer](https://polyhaven.com/a/sapele_veneer)
- [velour_velvet](https://polyhaven.com/a/velour_velvet)
- [wood_floor_deck](https://polyhaven.com/a/wood_floor_deck)

Модели:
- [bar_chair_round_01](https://polyhaven.com/a/bar_chair_round_01)
- [carrot_cake](https://polyhaven.com/a/carrot_cake)
- [ceramic_vase_01](https://polyhaven.com/a/ceramic_vase_01)
- [croissant](https://polyhaven.com/a/croissant)
- [desk_lamp_arm_01](https://polyhaven.com/a/desk_lamp_arm_01)
- [mid_century_lounge_chair](https://polyhaven.com/a/mid_century_lounge_chair)
- [modern_arm_chair_01](https://polyhaven.com/a/modern_arm_chair_01)
- [potted_plant_01](https://polyhaven.com/a/potted_plant_01)
- [potted_plant_02](https://polyhaven.com/a/potted_plant_02)
- [potted_plant_04](https://polyhaven.com/a/potted_plant_04)
- [standing_chalkboard_01](https://polyhaven.com/a/standing_chalkboard_01)
- [street_lamp_01](https://polyhaven.com/a/street_lamp_01)
- [throw_pillows_01](https://polyhaven.com/a/throw_pillows_01)
- [wall_clock](https://polyhaven.com/a/wall_clock)
- [wicker_basket_01](https://polyhaven.com/a/wicker_basket_01)
