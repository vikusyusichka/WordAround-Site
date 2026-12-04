import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ db: { __db: true } }));

type Op = { op: 'set' | 'update' | 'delete'; path: string; data?: Record<string, unknown> };

const fs = vi.hoisted(() => {
  class Timestamp {
    millis: number;
    constructor(m: number) {
      this.millis = m;
    }
    static fromMillis(m: number) {
      return new Timestamp(m);
    }
    toMillis() {
      return this.millis;
    }
  }
  const batches: Op[][] = [];
  const commit = vi.fn<(ops: Op[]) => Promise<void>>().mockResolvedValue(undefined);
  return {
    Timestamp,
    batches,
    commit,
    writeBatch: vi.fn(() => {
      const ops: Op[] = [];
      return {
        set: (ref: { path: string }, data: Record<string, unknown>) => ops.push({ op: 'set', path: ref.path, data }),
        update: (ref: { path: string }, data: Record<string, unknown>) =>
          ops.push({ op: 'update', path: ref.path, data }),
        delete: (ref: { path: string }) => ops.push({ op: 'delete', path: ref.path }),
        commit: () => {
          batches.push(ops);
          return commit(ops);
        },
      };
    }),
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    collection: vi.fn((_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })),
    doc: vi.fn((col: { path: string }, id: string) => ({ path: `${col.path}/${id}` })),
    query: vi.fn((col: unknown) => col),
    where: vi.fn(),
  };
});

vi.mock('firebase/firestore', () => fs);

import {
  createClass,
  deleteClass,
  fetchClass,
  joinClass,
  leaveClass,
  removeStudent,
  replaceClassCode,
} from './classService';
import type { ClassInfo, ClassMembership } from './model';

const cls: ClassInfo = {
  id: 'c1',
  name: 'Spanish B1',
  ownerId: 't1',
  teacherName: 'Ms K',
  code: 'OLD222',
  createdAt: 0,
  updatedAt: 0,
};

const roster = (...uids: string[]) => ({
  docs: uids.map((uid) => ({ id: uid, data: () => ({ name: uid, joinedAt: 0 }) })),
});

const paths = (ops: Op[]) => ops.map((o) => `${o.op} ${o.path}`);

const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });

beforeEach(() => {
  fs.batches.length = 0;
  fs.commit.mockReset().mockResolvedValue(undefined);
  fs.getDoc.mockReset();
  fs.getDocs.mockReset();
});

describe('creating a class', () => {
  it('writes the class and its code together', async () => {
    const created = await createClass({ uid: 't1', teacherName: 'Ms K' }, 'Spanish B1', 1_000);
    expect(fs.batches).toHaveLength(1);
    const [classOp, codeOp] = fs.batches[0]!;
    expect(classOp).toMatchObject({ op: 'set', path: `classes/${created.id}` });
    expect(classOp!.data).toMatchObject({ name: 'Spanish B1', ownerId: 't1', teacherName: 'Ms K', code: created.code });
    expect(codeOp).toMatchObject({
      op: 'set',
      path: `classCodes/${created.code}`,
      data: { classId: created.id, ownerId: 't1', className: 'Spanish B1', teacherName: 'Ms K' },
    });
  });

  it('tries another code when one is taken', async () => {
    fs.commit.mockRejectedValueOnce(denied);
    const created = await createClass({ uid: 't1', teacherName: 'Ms K' }, 'B1');
    expect(fs.batches).toHaveLength(2);
    expect(fs.batches[1]![1]!.path).toBe(`classCodes/${created.code}`);
  });

  it('gives up on any other failure at once', async () => {
    fs.commit.mockRejectedValueOnce(new Error('offline'));
    await expect(createClass({ uid: 't1', teacherName: 'Ms K' }, 'B1')).rejects.toThrow('offline');
    expect(fs.batches).toHaveLength(1);
  });
});

describe('a new code', () => {
  it('replaces the old one on the class', async () => {
    const code = await replaceClassCode(cls);
    expect(paths(fs.batches[0]!)).toEqual([`set classCodes/${code}`, 'update classes/c1', 'delete classCodes/OLD222']);
    expect(fs.batches[0]![1]!.data).toMatchObject({ code });
  });
});

describe('joining', () => {
  it('writes the roster entry, the student’s record and the consent in one batch', async () => {
    await joinClass(
      { code: 'K7M2QX', classId: 'c1', ownerId: 't1', className: 'Spanish B1', teacherName: 'Ms K' },
      { uid: 's1', name: 'Olena' },
    );
    expect(fs.batches).toHaveLength(1);
    const [member, membership, link] = fs.batches[0]!;
    expect(member).toMatchObject({ path: 'classes/c1/members/s1', data: { uid: 's1', name: 'Olena', code: 'K7M2QX' } });
    expect(membership).toMatchObject({ path: 'users/s1/classMemberships/c1', data: { teacherId: 't1' } });
    expect(link).toMatchObject({ path: 'users/s1/teacherLinks/t1', data: { teacherId: 't1' } });
  });
});

describe('leaving', () => {
  const m = (classId: string, teacherId: string): ClassMembership => ({
    classId,
    teacherId,
    className: '',
    teacherName: '',
    joinedAt: 0,
  });

  it('withdraws the consent with the teacher’s last class', async () => {
    await leaveClass('s1', m('c1', 't1'), [m('c1', 't1'), m('c9', 't2')]);
    expect(paths(fs.batches[0]!)).toEqual([
      'delete classes/c1/members/s1',
      'delete users/s1/classMemberships/c1',
      'delete users/s1/teacherLinks/t1',
    ]);
  });

  it('keeps it while another class of that teacher remains', async () => {
    await leaveClass('s1', m('c1', 't1'), [m('c1', 't1'), m('c2', 't1')]);
    expect(paths(fs.batches[0]!)).not.toContain('delete users/s1/teacherLinks/t1');
  });
});

describe('the teacher', () => {
  it('removing a student also withdraws their consent', async () => {
    fs.getDocs.mockResolvedValue(roster('s2'));
    await removeStudent(cls, 's1', ['c2']);
    expect(paths(fs.batches[0]!)).toEqual([
      'delete classes/c1/members/s1',
      'delete users/s1/classMemberships/c1',
      'delete users/s1/teacherLinks/t1',
    ]);
  });

  it('keeps the consent of a student still in another of their classes', async () => {
    fs.getDocs.mockResolvedValue(roster('s1'));
    await removeStudent(cls, 's1', ['c2']);
    expect(paths(fs.batches[0]!)).not.toContain('delete users/s1/teacherLinks/t1');
  });

  it('deleting a class takes its work and every student out before the class goes', async () => {
    fs.getDocs.mockImplementation(async (col: { path: string }) =>
      col.path === 'classes/c1/members'
        ? roster('s1', 's2')
        : col.path === 'classes/c1/assignments'
          ? roster('a1')
          : roster('s2'),
    );
    await deleteClass(cls, ['c2']);
    expect(fs.batches).toHaveLength(3);
    expect(paths(fs.batches[0]!)).toEqual(['delete classes/c1/assignments/a1']);
    expect(paths(fs.batches[1]!)).toEqual([
      'delete classes/c1/members/s1',
      'delete users/s1/classMemberships/c1',
      'delete users/s1/teacherLinks/t1',
      'delete classes/c1/members/s2',
      'delete users/s2/classMemberships/c1',
    ]);
    expect(paths(fs.batches[2]!)).toEqual(['delete classCodes/OLD222', 'delete classes/c1']);
  });
});

describe('reading a class', () => {
  it('is null for a reader the rules turn away', async () => {
    fs.getDoc.mockRejectedValue(denied);
    await expect(fetchClass('c1')).resolves.toBeNull();
  });

  it('passes other failures on', async () => {
    fs.getDoc.mockRejectedValue(new Error('offline'));
    await expect(fetchClass('c1')).rejects.toThrow('offline');
  });
});
