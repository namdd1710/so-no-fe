'use client';

import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import MoneyText from './MoneyText';

type Props = { debt: number; deduction: number };

/** Hai tổng có cùng phạm vi: số dư = khoản nợ − khoản trừ. */
export default function BalanceBreakdown({ debt, deduction }: Props) {
  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} useFlexGap>
        {[
          { label: 'Khoản nợ', amount: debt, color: 'primary.main', background: 'rgba(21, 101, 192, 0.08)', icon: <AddIcon fontSize="small" /> },
          { label: 'Khoản trừ', amount: deduction, color: 'success.main', background: 'rgba(46, 125, 50, 0.08)', icon: <RemoveIcon fontSize="small" /> },
        ].map(({ label, amount, color, background, icon }) => (
          <Stack
            key={label}
            direction="row"
            alignItems="center"
            spacing={0.75}
            sx={{ flex: 1, minWidth: 0, bgcolor: background, color, border: 1, borderColor: color, borderRadius: 1, px: 1.25, py: 1 }}
          >
            {icon}
            <Typography variant="body2" sx={{ flex: 1 }}>{label}</Typography>
            <MoneyText amount={amount} suffix="₫" fontWeight={600} />
          </Stack>
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
        Số dư = khoản nợ − khoản trừ.
      </Typography>
    </Box>
  );
}
