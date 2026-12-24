// Short encouragement for the learner's first page. Lines without a name were written for this site.
const LINES = [
  ['Every sentence you try is a step forward, even the imperfect ones.'],
  ['A mistake is not the end of a sentence. It is the start of a better one.'],
  ['You do not need perfect English to share a good idea.'],
  ['Ten minutes today are worth more than two hours one day.'],
  ['Your accent tells people where you started. Your words tell them how far you have come.'],
  ['Fluency grows quietly. One day you notice that you stopped translating.'],
  ['Speak first. Correct later. That is how confidence begins.'],
  ['Every new word opens a door to a new conversation.'],
  ['Progress is easier to see when you look back. Remember your first lesson?'],
  ['Learning a language as an adult takes courage. You already have it.'],
  ['Listen a little, speak a little, write a little. Little becomes a lot.'],
  ['The best time to use a new word is today.'],
  ['You are not slow. You are building something that lasts.'],
  ['Questions are a sign of strength. Keep asking them.'],
  ['English will not change who you are. It will help more people know you.'],
  ['Practise when it is easy, and it will be there when it is difficult.'],
  ['One more lesson finished is one less thing to fear in your next conversation.'],
  ['Do not compare your English with other people’s. Compare it with yours last month.'],
  ['Good learners are not people who never forget. They are people who come back.'],
  ['Small effort, repeated often, looks like talent.'],
  ['Be patient with your English and proud of your effort.'],
  ['The word you struggled with today may be the word you teach someone tomorrow.'],
  ['Reading aloud is practice for being heard. You deserve to be heard.'],
  ['Each lesson is an investment in the conversations of your future.'],
  ['Your goal is not to sound like someone else. It is to be understood as yourself.'],
  ['When a sentence feels hard, make it shorter. Clear is better than complicated.'],
  ['Busy week? One short activity still counts.'],
  ['Every expert speaker once searched for the right word.'],
  ['Curiosity learns faster than fear.'],
  ['You have learned one language already. You know how this works.'],
  ['The grammar you find difficult today will feel natural with use.'],
  ['Keep going. The next breakthrough usually comes just after the difficult part.'],
  ['Listening well is half of speaking well.'],
  ['A new language gives you a second chance to say hello to the world.'],
  ['Your future colleagues, clients and friends will be glad you did not stop today.'],
  ['The limits of my language mean the limits of my world.', 'Ludwig Wittgenstein'],
  ['It is not because things are difficult that we do not dare. It is because we do not dare that they are difficult.', 'Seneca'],
  ['Those who know nothing of foreign languages know nothing of their own.', 'Johann Wolfgang von Goethe'],
  ['Traveller, there is no road. The road is made by walking.', 'Antonio Machado', 'Caminante, no hay camino, se hace camino al andar.'],
  ['A journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['Fall seven times, stand up eight.', 'Japanese proverb'],
  ['Little by little, one goes far.', 'Spanish proverb', 'Poco a poco se va lejos.'],
  ['Whoever keeps trying gets there.', 'Spanish proverb', 'El que la sigue, la consigue.'],
  ['Little by little fills the measure.', 'Swahili proverb', 'Haba na haba hujaza kibaba.'],
  ['Little by little, the bird builds its nest.', 'French proverb', 'Petit à petit, l’oiseau fait son nid.'],
  ['Dripping water hollows out the stone.', 'Latin proverb', 'Gutta cavat lapidem.'],
  ['Well begun is half done.', 'Greek proverb'],
  ['Where there is a will, there is a way.', 'English proverb'],
];
/** A different line each time. Nothing comes back until all of them have been shown. */
export function nextQuote() {
  let left = []; try { left = JSON.parse(localStorage.getItem('quotes')) || []; } catch { /* private window */ }
  left = left.filter(i => LINES[i]); if (!left.length) { left = LINES.map((_, i) => i); for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; } }
  const [text, by, original] = LINES[left.pop()]; try { localStorage.setItem('quotes', JSON.stringify(left)); } catch { /* private window */ }
  return { text, by, original };
}
export const quoteCount = LINES.length;
export const allQuotes = () => LINES.map(([text, by, original]) => ({ text, by, original }));
