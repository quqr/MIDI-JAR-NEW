//! 平台条件豁免：本文件的部分条目仅被桌面代码消费。
#![cfg_attr(not(desktop), allow(dead_code))]
pub struct InternalOutput;
impl InternalOutput {
    pub fn new() -> Self {
        Self
    }
}
