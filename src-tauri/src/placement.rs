use crate::settings::WindowPlacement;

/// 画面の上端・下端から、画面の高さのこの割合だけ離す。上端にはメニューバーがある
const EDGE_RATIO: f64 = 0.15;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// ディスプレイの中で、ウィンドウの左上をどこに置くかを返す。単位はディスプレイと同じ (物理ピクセル)
pub fn origin(display: Area, window: (f64, f64), placement: WindowPlacement) -> (f64, f64) {
    let (width, height) = window;
    let x = display.x + (display.width - width) / 2.0;
    let y = match placement {
        WindowPlacement::Top => display.y + display.height * EDGE_RATIO,
        WindowPlacement::Center => display.y + (display.height - height) / 2.0,
        WindowPlacement::Bottom => display.y + display.height * (1.0 - EDGE_RATIO) - height,
    };
    (x, y)
}

/// 点が、どれかのディスプレイの中にあるかを返す
pub fn contains(displays: &[Area], x: f64, y: f64) -> bool {
    displays.iter().any(|display| {
        x >= display.x
            && x < display.x + display.width
            && y >= display.y
            && y < display.y + display.height
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const DISPLAY: Area = Area {
        x: 0.0,
        y: 0.0,
        width: 1000.0,
        height: 800.0,
    };

    #[test]
    fn 中央はディスプレイの縦横の真ん中に置く() {
        assert_eq!(
            origin(DISPLAY, (400.0, 200.0), WindowPlacement::Center),
            (300.0, 300.0)
        );
    }

    #[test]
    fn 上寄りは上端から離して置く() {
        assert_eq!(
            origin(DISPLAY, (400.0, 200.0), WindowPlacement::Top),
            (300.0, 120.0)
        );
    }

    #[test]
    fn 下寄りはウィンドウの下端を下端から離して置く() {
        assert_eq!(
            origin(DISPLAY, (400.0, 200.0), WindowPlacement::Bottom),
            (300.0, 480.0)
        );
    }

    #[test]
    fn 原点が0ではないディスプレイでは原点のぶんだけずらす() {
        let second = Area {
            x: 1000.0,
            y: -200.0,
            ..DISPLAY
        };

        assert_eq!(
            origin(second, (400.0, 200.0), WindowPlacement::Center),
            (1300.0, 100.0)
        );
    }

    #[test]
    fn ディスプレイの中の点は中にあると判定する() {
        assert!(contains(&[DISPLAY], 10.0, 20.0));
    }

    #[test]
    fn どのディスプレイにも入らない点は外にあると判定する() {
        assert!(!contains(&[DISPLAY], 1500.0, 20.0));
    }

    #[test]
    fn 二つめのディスプレイの中の点も中にあると判定する() {
        let second = Area {
            x: 1000.0,
            y: 0.0,
            ..DISPLAY
        };

        assert!(contains(&[DISPLAY, second], 1500.0, 20.0));
    }
}
