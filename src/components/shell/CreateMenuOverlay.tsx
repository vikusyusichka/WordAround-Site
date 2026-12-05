/* Mobile radial create-menu — the signature "fan" kept for touch. A blurred
   backdrop plus the 5 create actions springing out onto an arc with a stagger
   (Motion). Actions are stubs until Phase 3. Desktop uses the CreateMenu
   dropdown instead. */
import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/primitives/Icon';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { CREATE_ITEMS, CREATE_ROUTES } from '@/lib/createMenu';

const usePad = () => {
  const [isPad, setIsPad] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 700px)');
    const update = () => setIsPad(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return isPad;
};

/* Width the page really has (a desktop scrollbar takes some of the window). */
const useViewportWidth = () => {
  const [width, setWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const update = () => setWidth(document.documentElement.clientWidth);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return width;
};

/* Gap kept between the outermost buttons and the screen edge. */
const EDGE_MARGIN = 8;

interface CreateMenuOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateMenuOverlay = ({ isOpen, onClose }: CreateMenuOverlayProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isPad = usePad();
  const viewportWidth = useViewportWidth();
  const spring = { type: 'spring' as const, stiffness: 90, damping: 18, mass: 1 };
  useEscapeKey(isOpen, onClose);

  /* The iOS offsets assume a phone at least ~390pt wide. On narrower
     screens (360px is common) the outer Folder / Essay buttons would hang off
     the edges, so the whole fan shrinks just enough to fit. */
  const buttonWidth = isPad ? 100 : 78;
  const widestOffset = Math.max(...CREATE_ITEMS.map((item) => Math.abs(isPad ? item.xPad : item.x)));
  const fit = Math.min(1, (viewportWidth / 2 - buttonWidth / 2 - EDGE_MARGIN) / widestOffset);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 backdrop-blur-md lg:hidden"
          style={{ background: 'rgba(246,246,251,0.4)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <div className="absolute bottom-[132px] left-1/2">
            {CREATE_ITEMS.map((item) => {
              const x = (isPad ? item.xPad : item.x) * fit;
              const y = (isPad ? item.yPad : item.y) * fit;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[7px]"
                  style={{ width: buttonWidth, height: isPad ? 112 : 86 }}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
                  animate={{ x, y, scale: 1, opacity: 1 }}
                  exit={{ x: 0, y: 0, scale: 0.2, opacity: 0 }}
                  transition={{ ...spring, delay: item.delay }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                    const to = CREATE_ROUTES[item.id];
                    if (to) void navigate({ to });
                  }}
                >
                  <span className="grid size-[58px] place-items-center rounded-full bg-(--color-surface)/98 shadow-[0_7px_12px_rgba(0,0,0,0.10)] md:size-[78px]">
                    <Icon name={item.icon} className="size-[22px] text-(--color-home-brand) md:size-[30px]" />
                  </span>
                  <span className="text-[13px] font-semibold text-(--color-home-brand) md:text-base">
                    {t(item.labelKey)}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
