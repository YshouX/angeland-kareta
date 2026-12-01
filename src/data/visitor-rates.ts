export const admissionRates = {
  day_tour: { adult: 10000, discount: 8000 },
  overnight: { adult: 20000, discount: 16000 },
} as const

export const adultAdmission = {
  day: '₱' + admissionRates.day_tour.adult / 100,
  overnight: '₱' + admissionRates.overnight.adult / 100,
  unit: 'per person',
  age: 'ages 16+',
} as const

const firstCome = 'No time limit; first come, first served'

export const waterActivityRentals = [
  ['Adult Life Vest', '₱50', 'Per Pax'],
  ["Kids' Life Vest", '₱30', 'Per Pax'],
  ['Salbabida', '₱30', 'Per Pax'],
  ['Inflatable Banana Bed', '₱30', 'Rental'],
  ['Ordinary Kayak', 'Free', firstCome],
  ['Kayak Boat', '₱100/hour', '2 boats available'],
  ['Surfboard', 'Free', firstCome],
] as const

export const cookingRentals = [
  ['Butane Stove Only', '₱100/unit'],
  ['Butane Only', '₱100/pc'],
  ['Kaldero', '₱100/pc'],
  ['Kawali', '₱100/pc'],
  ['Kutsilyo', '₱20/pc'],
  ['Complete Utensil Set', '₱500/set'],
  ['Utensil Set without Kaldero and Kawali', '₱300/set'],
] as const

export const utensilSetInclusions = [
  '1 Kaldero', '1 Kawali', '5 Plates', '5 Small Bowls', '5 Large Bowls',
  '5 Spoons', '5 Forks', '5 Drinking Glasses', '1 Pitcher', '1 Ladle',
  '1 Serving Ladle', '1 Basin',
] as const
