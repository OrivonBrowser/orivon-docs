import React from 'react';
import {FIX_LABEL} from './labels';
import styles from './fix.module.css';

export default function Fix({fix}) {
  return FIX_LABEL[fix] ? <span className={`${styles.fix} ${styles[fix]}`}>{FIX_LABEL[fix]}</span> : null;
}
