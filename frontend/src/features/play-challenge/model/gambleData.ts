import moreLessSeed from './data/more-less-seed.json'

export type MoreLessQuestion = {
  question: string
  reference_value: number
  correct_value: number
  unit: string | null
  correct_side: 'MORE' | 'LESS'
}
const moreLessQuestions = moreLessSeed.questions as MoreLessQuestion[]
export const randomMoreLess = () => moreLessQuestions[Math.floor(Math.random() * moreLessQuestions.length)]
export const randomGambleType = () =>
  (['MORE_LESS', 'ROULETTE'] as const)[Math.floor(Math.random() * 2)]
