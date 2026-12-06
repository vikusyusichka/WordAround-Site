import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { FreeSpeakingTopicCard } from './FreeSpeakingTopicCard';
import { ConversationResultView } from './ConversationResultView';
import { DescribePictureImageCard } from './DescribePictureImageCard';
import type { SpeakingFeedback } from '@/lib/speakingTypes';

describe('FreeSpeakingTopicCard', () => {
  it('renders title, description and chips', () => {
    render(
      <FreeSpeakingTopicCard
        title="Weekend plans"
        description="Talk about your weekend."
        chips={['B1', 'Daily']}
        accentColor="#3CCF91"
      />,
    );
    expect(screen.getByText('Weekend plans')).toBeInTheDocument();
    expect(screen.getByText('Talk about your weekend.')).toBeInTheDocument();
    expect(screen.getByText('B1')).toBeInTheDocument();
    expect(screen.getByText('Daily')).toBeInTheDocument();
  });
});

describe('ConversationResultView', () => {
  const feedback: SpeakingFeedback = {
    overallScore: 78,
    summary: 'Nice fluent answers.',
    grammar: { title: 'Grammar', rating: 'Good', score: 80, explanation: 'Solid.', iconName: 'text.book.closed.fill' },
    pronunciation: { title: 'Pronunciation', rating: 'Estimated', score: 70, explanation: 'n/a', iconName: 'waveform' },
    vocabulary: { title: 'Vocabulary', rating: 'Good', score: 76, explanation: 'Varied.', iconName: 'character.book.closed.fill' },
    fluency: { title: 'Fluency', rating: 'Great', score: 84, explanation: 'Smooth.', iconName: 'bubble.left.and.bubble.right.fill' },
    extraMetrics: [],
    corrections: [
      { originalText: 'I go yesterday', correctedText: 'I went yesterday', explanation: 'past tense', category: 'grammar' },
    ],
    transcript: 'You: I go yesterday',
    isFallback: false,
  };

  it('shows the overall score, summary and a correction', () => {
    render(
      <ConversationResultView
        feedback={feedback}
        subtitle="Weekend plans"
        chips={['English', 'B1']}
        accentColor="#3CCF91"
        fallbackReason={null}
        onBack={() => {}}
      />,
    );
    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText('Nice fluent answers.')).toBeInTheDocument();
    expect(screen.getByText('I went yesterday')).toBeInTheDocument();
  });

  const view = (fb: SpeakingFeedback, taskKind?: 'topic' | 'picture') =>
    render(
      <ConversationResultView
        feedback={fb}
        subtitle="Describe Picture"
        chips={['English', 'B1']}
        accentColor="#3CCF91"
        fallbackReason={null}
        taskKind={taskKind}
        onBack={() => {}}
      />,
    );

  /* QA: a description of another photo got 85% and no word about it. */
  it('says plainly when the answer was not about the task', () => {
    view({ ...feedback, overallScore: 40, taskFit: 'offTask' }, 'picture');
    expect(screen.getByText('Not about the task')).toBeInTheDocument();
    expect(screen.getByText(/doesn’t match the photo, so the score is 40% at most/)).toBeInTheDocument();
  });

  it('says when the photo was not compared, and nothing when the answer fits', () => {
    const { unmount } = view({ ...feedback, taskFit: 'unchecked' }, 'picture');
    expect(screen.getByText(/Whether your description matches the photo was not checked/)).toBeInTheDocument();
    unmount();
    view({ ...feedback, taskFit: 'onTask' }, 'topic');
    expect(screen.queryByText('Not about the task')).not.toBeInTheDocument();
    expect(screen.queryByText(/was not checked/)).not.toBeInTheDocument();
  });

  /* QA: a Pronunciation number for text that was never heard. */
  it('shows no number for a metric that was not measured', () => {
    view({ ...feedback, pronunciation: { ...feedback.pronunciation, unmeasured: true } });
    expect(screen.getByText('Not measured (needs audio)')).toBeInTheDocument();
    expect(screen.queryByText('70')).not.toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
  });
});

describe('DescribePictureImageCard', () => {
  const image = {
    id: 'abc',
    imageURL: 'https://images.unsplash.com/photo-1',
    authorName: 'Ada Lovelace',
    authorURL: 'https://unsplash.com/@ada',
    description: null,
  };

  it('renders the photo, the required Unsplash attribution link and the prompt chips', () => {
    render(
      <DescribePictureImageCard
        image={image}
        isLoading={false}
        error={null}
        accentColor="#F7A310"
        onRetry={() => {}}
      />,
    );
    expect(screen.getByRole('img')).toHaveAttribute('src', image.imageURL);
    const credit = screen.getByRole('link', { name: 'Ada Lovelace' });
    expect(credit).toHaveAttribute('href', image.authorURL);
    expect(screen.getByText('people')).toBeInTheDocument();
    expect(screen.getByText('emotions')).toBeInTheDocument();
  });

  it('shows the error state with a retry button and no image', () => {
    const onRetry = vi.fn();
    render(
      <DescribePictureImageCard
        image={null}
        isLoading={false}
        error="Too many requests. Please try again shortly."
        accentColor="#F7A310"
        onRetry={onRetry}
      />,
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(/Too many requests/)).toBeInTheDocument();
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
