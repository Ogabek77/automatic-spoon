import { useState } from 'react';
import { imgUrl } from '../lib/api';
import { cx } from './ui';

/** Dish photo, or a warm gradient with the dish emoji while there is no photo. */
export const DishImage = ({
  image,
  emoji,
  hue,
  className,
  size = 'md',
}: {
  image: string | null;
  emoji: string;
  hue: number;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const showImg = image && !failed;
  return (
    <div className={cx('dimg', `dimg-${size}`, className)} style={{ ['--h' as string]: hue }}>
      {(!showImg || !loaded) && <span className="dimg-emoji">{emoji || '🍽️'}</span>}
      {showImg && (
        <img
          src={imgUrl(image)}
          alt=""
          loading="lazy"
          decoding="async"
          className={cx(loaded && 'is-loaded')}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
};
