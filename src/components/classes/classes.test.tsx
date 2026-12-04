import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

import '@/lib/i18n';
import { ConsentDetails } from './ConsentDetails';
import { JoinCodeForm } from './JoinCodeForm';

beforeEach(() => navigate.mockReset());

describe('joining with a code', () => {
  it('goes to the join screen with the code tidied up', async () => {
    render(<JoinCodeForm />);
    await userEvent.type(screen.getByLabelText('Class code'), 'k7m-2qx');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/join/$code', params: { code: 'K7M2QX' } });
  });

  it('says what a code looks like instead of going nowhere', async () => {
    render(<JoinCodeForm />);
    await userEvent.type(screen.getByLabelText('Class code'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('A class code is 6 letters and numbers.');
  });
});

describe('what the teacher sees', () => {
  it('is spelled out before joining, both what they see and what they don’t', () => {
    render(<ConsentDetails teacherName="Ms K" />);
    expect(screen.getByRole('heading', { name: 'Ms K will see' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "Ms K won't see" })).toBeInTheDocument();
    expect(screen.getByText(/Every exercise you finish/)).toBeInTheDocument();
    expect(screen.getByText(/Other students in the class don't see you/)).toBeInTheDocument();
  });

  it('reads in the present once the student is in the class', () => {
    render(<ConsentDetails teacherName="Ms K" joined />);
    expect(screen.getByRole('heading', { name: 'Ms K sees' })).toBeInTheDocument();
  });
});
